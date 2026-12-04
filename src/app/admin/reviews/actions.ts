"use server";
import { revalidatePath } from "next/cache";
import { productById } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { logActivity, requireStaff } from "@/lib/staff";

const where = async (id: number) => {
  const r = await db.review.findUnique({ where: { id } });
  const p = r ? await productById(r.productId) : null;
  return { r, label: r ? `${r.rating}★ review by ${r.name} on ${p?.name ?? "a product"}` : "", path: p ? `/p/${p.slug}` : "" };
};

export async function setReviewStatus(fd: FormData) {
  const me = await requireStaff("products");
  const id = Number(fd.get("id")) || 0;
  const status = String(fd.get("status"));
  if (!["approved", "hidden", "pending"].includes(status)) return;
  const { r, label, path } = await where(id);
  if (!r) return;
  await db.review.update({ where: { id }, data: { status } });
  await logActivity(me, `${status === "approved" ? "Approved" : status === "hidden" ? "Hid" : "Moved back to waiting"} ${label}`, "/admin/reviews");
  revalidatePath("/admin", "layout");
  if (path) revalidatePath(path);
}

export async function saveReply(fd: FormData) {
  const me = await requireStaff("products");
  const id = Number(fd.get("id")) || 0;
  const reply = String(fd.get("reply") ?? "").trim().slice(0, 1000);
  const { r, label, path } = await where(id);
  if (!r) return;
  await db.review.update({ where: { id }, data: { reply: reply || null } });
  await logActivity(me, `${reply ? "Replied to" : "Removed reply on"} ${label}`, "/admin/reviews");
  revalidatePath("/admin/reviews");
  if (path) revalidatePath(path);
}

export async function deleteReview(fd: FormData) {
  const me = await requireStaff("products");
  const id = Number(fd.get("id")) || 0;
  const { r, label, path } = await where(id);
  if (!r) return;
  await db.review.delete({ where: { id } });
  await logActivity(me, `Deleted ${label}`, "/admin/reviews");
  revalidatePath("/admin", "layout");
  if (path) revalidatePath(path);
}
