"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { toCents } from "@/lib/admin-products";
import { couponText, normCode } from "@/lib/coupons";
import { db } from "@/lib/db";
import { logActivity, requireStaff } from "@/lib/staff";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const back = (q: string) => { revalidatePath("/admin/coupons"); redirect(`/admin/coupons?${q}`); };

export async function saveCoupon(fd: FormData) {
  const me = await requireStaff("products");
  const id = Number(fd.get("id")) || 0;
  const code = normCode(fd.get("code"));
  const type = ["percent", "amount", "freeship"].includes(String(fd.get("type"))) ? String(fd.get("type")) : "percent";
  const raw = String(fd.get("value") ?? "");
  const value = type === "percent" ? Math.round(Number(raw)) : type === "amount" ? toCents(raw) ?? NaN : 0;
  const minSpend = toCents(String(fd.get("minSpend") ?? "") || "0") ?? 0;
  const startsOn = DAY.test(String(fd.get("startsOn"))) ? String(fd.get("startsOn")) : "";
  const endsOn = DAY.test(String(fd.get("endsOn"))) ? String(fd.get("endsOn")) : "";
  const maxUses = Math.max(0, Math.floor(Number(fd.get("maxUses")) || 0));
  const err = !/^[A-Z0-9_-]{3,40}$/.test(code) ? "code"
    : type === "percent" && !(value >= 1 && value <= 100) ? "percent"
    : type === "amount" && !(value > 0) ? "amount"
    : endsOn && startsOn && endsOn < startsOn ? "dates" : "";
  if (err) back(`error=${err}${id ? `&edit=${id}` : ""}`);
  const clash = await db.coupon.findFirst({ where: { code, NOT: { id } } });
  if (clash) back(`error=taken${id ? `&edit=${id}` : ""}`);
  const data = {
    code, type, value: Number.isNaN(value) ? 0 : value, minSpend: Number.isNaN(minSpend) ? 0 : minSpend, startsOn, endsOn, maxUses,
    oncePerCustomer: fd.get("oncePerCustomer") === "on", active: fd.get("active") === "on",
    note: String(fd.get("note") ?? "").trim().slice(0, 200),
  };
  if (id) await db.coupon.update({ where: { id }, data }); else await db.coupon.create({ data });
  await logActivity(me, `${id ? "Edited" : "Added"} discount code ${code} (${couponText(data)})`, "/admin/coupons");
  back("saved=1");
}

export async function deleteCoupon(fd: FormData) {
  const me = await requireStaff("products");
  const c = await db.coupon.delete({ where: { id: Number(fd.get("id")) || 0 } }).catch(() => null);
  if (c) await logActivity(me, `Deleted discount code ${c.code}`, "/admin/coupons");
  back("deleted=1");
}
