import "server-only";
import { db } from "./db";
import { todaySG } from "./delivery";
import { money } from "./money";

export type CouponType = "percent" | "amount" | "freeship";
export const normCode = (s: unknown) => String(s ?? "").trim().toUpperCase().replace(/\s+/g, "").slice(0, 40);

/** What a code gives, in words, e.g. "10% off" or "$15 off orders from $100". */
export function couponText(c: { type: string; value: number; minSpend: number }) {
  const what = c.type === "percent" ? `${c.value}% off` : c.type === "amount" ? `${money(c.value)} off` : "Free delivery";
  return c.minSpend ? `${what} orders from ${money(c.minSpend)}` : what;
}

/** Orders that count as a use of the code (cancelled ones give it back). */
export const usesOf = (code: string, email?: string) =>
  db.order.count({ where: { couponCode: code, status: { not: "CANCELLED" }, ...(email ? { email } : {}) } });

export type CouponCheck =
  | { ok: true; code: string; discount: number; freeDelivery: boolean; text: string }
  | { ok: false; error: string };

/**
 * Checks a code against a products total (cents). Used for the "Apply" button and again when the order is placed,
 * so the discount is always worked out on the server.
 */
export async function checkCoupon(raw: unknown, subtotal: number, email = ""): Promise<CouponCheck> {
  const code = normCode(raw);
  if (!code) return { ok: false, error: "Enter a code." };
  const c = await db.coupon.findUnique({ where: { code } }).catch(() => null);
  const today = todaySG();
  if (!c || !c.active || (c.startsOn && today < c.startsOn)) return { ok: false, error: "That code isn't valid." };
  if (c.endsOn && today > c.endsOn) return { ok: false, error: "That code has expired." };
  if (c.minSpend && subtotal < c.minSpend) return { ok: false, error: `This code is for orders from ${money(c.minSpend)} (before delivery).` };
  if (c.maxUses && (await usesOf(code)) >= c.maxUses) return { ok: false, error: "That code has been fully used." };
  if (c.oncePerCustomer && email && (await usesOf(code, email.trim().toLowerCase())) > 0) return { ok: false, error: "You've already used this code." };
  const discount = c.type === "percent" ? Math.round((subtotal * Math.min(100, Math.max(0, c.value))) / 100)
    : c.type === "amount" ? Math.min(subtotal, Math.max(0, c.value)) : 0;
  return { ok: true, code, discount, freeDelivery: c.type === "freeship", text: couponText(c) };
}
