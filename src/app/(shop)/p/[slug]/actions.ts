"use server";
import { productById } from "@/lib/catalogue";
import { currentCustomer } from "@/lib/customers";
import { db } from "@/lib/db";

export type ReviewState = { ok?: boolean; error?: string };

/** A customer's review. It waits for a staff member to approve it (Admin → Reviews). */
export async function submitReview(_: ReviewState, fd: FormData): Promise<ReviewState> {
  if (String(fd.get("website") ?? "")) return { ok: true }; // spam trap: a hidden field people never fill
  const p = await productById(String(fd.get("productId") ?? ""));
  if (!p) return { error: "Product not found." };
  const rating = Math.round(Number(fd.get("rating")));
  const name = String(fd.get("name") ?? "").trim().slice(0, 60);
  const title = String(fd.get("title") ?? "").trim().slice(0, 100);
  const body = String(fd.get("body") ?? "").trim().slice(0, 2000);
  if (!(rating >= 1 && rating <= 5)) return { error: "Choose 1 to 5 stars." };
  if (!name) return { error: "Please add your name (first name is fine)." };
  if (body.length < 10) return { error: "Please write a few words about it." };
  if (/https?:\/\/|www\./i.test(body + title)) return { error: "Please leave out web links." };

  const member = await currentCustomer();
  // "Verified buyer" when the signed-in customer has a paid order with this product.
  const bought = member ? await db.orderLine.count({ where: { productId: p.id, order: { customerId: member.id, status: { notIn: ["AWAITING_PAYMENT", "CANCELLED"] } } } }) : 0;
  const recent = await db.review.count({ where: { productId: p.id, name, createdAt: { gte: new Date(Date.now() - 86400_000) } } });
  if (recent >= 2) return { error: "Thanks, we already have your review for this product." };
  await db.review.create({ data: { productId: p.id, customerId: member?.id ?? null, name, rating, title, body, verified: bought > 0 } });
  return { ok: true };
}
