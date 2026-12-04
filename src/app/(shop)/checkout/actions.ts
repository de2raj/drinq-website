"use server";
import { headers } from "next/headers";
import { productById } from "@/lib/catalogue";
import { checkCoupon, type CouponCheck } from "@/lib/coupons";
import { placeOrder, type CheckoutInput, type CheckoutResult } from "@/lib/orders";

/** The "Apply" button for a discount code: prices the cart on the server and checks the code. */
export async function applyCoupon(code: string, lines: { id: string; qty: number }[], email: string): Promise<CouponCheck> {
  let subtotal = 0;
  for (const l of (lines ?? []).slice(0, 100)) {
    const p = await productById(String(l.id));
    const qty = Math.floor(Number(l.qty));
    if (p && qty >= 1 && qty <= 99) subtotal += p.price * qty;
  }
  return checkCoupon(code, subtotal, String(email ?? "").slice(0, 150));
}

export async function submitOrder(input: CheckoutInput): Promise<CheckoutResult> {
  const h = await headers();
  const site = process.env.SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  try {
    return await placeOrder(input, site.replace(/\/$/, ""));
  } catch (e) {
    console.error("Checkout failed", e);
    return { ok: false, errors: { form: "Something went wrong placing your order. Nothing was charged — please try again." } };
  }
}
