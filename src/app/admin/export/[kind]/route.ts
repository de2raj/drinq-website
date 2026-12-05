import { everyProduct } from "@/lib/catalogue";
import { csvResponse } from "@/lib/csv";
import { db } from "@/lib/db";
import { todaySG } from "@/lib/delivery";
import { can, type Area } from "@/lib/roles";
import { currentStaff, logActivity } from "@/lib/staff";

const AREA: Record<string, Area> = { products: "products", orders: "orders", customers: "customers" };
const d = (c: number) => (c / 100).toFixed(2);
const sg = (t: Date | null) => (t ? new Date(t.getTime() + 8 * 3600_000).toISOString().replace("T", " ").slice(0, 16) : "");

/** Admin → Import / export: CSV downloads. ?from=YYYY-MM-DD&to=YYYY-MM-DD for orders. */
export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const me = await currentStaff();
  if (!me) return new Response("Sign in first", { status: 401 });
  if (!AREA[kind] || !can(me.role, AREA[kind])) return new Response("No access", { status: 403 });
  const stamp = todaySG();
  await logActivity(me, `Exported ${kind} (CSV)`, "/admin/import");

  if (kind === "products") {
    const all = await everyProduct();
    return csvResponse(`drinq-products-${stamp}.csv`, [
      ["id", "sku", "name", "brand", "size", "price", "usual_price", "in_stock", "shown", "categories", "origin", "abv", "slug"],
      ...all.map((p) => [p.id, p.sku, p.name, p.brand, p.size, d(p.price), p.was > p.price ? d(p.was) : "", p.inStock ? "yes" : "no", p.active ? "yes" : "no", p.categories.join("|"), p.origin, p.abv ?? "", p.slug]),
    ]);
  }
  if (kind === "customers") {
    const list = await db.customer.findMany({ orderBy: { id: "asc" }, include: { orders: { select: { total: true, status: true } } } });
    return csvResponse(`drinq-customers-${stamp}.csv`, [
      ["id", "name", "email", "phone", "address", "unit", "postal", "birthday", "tags", "marketing_ok", "has_account", "status", "status_reason", "orders", "paid_total", "joined"],
      ...list.map((c) => {
        const paid = c.orders.filter((o) => !["AWAITING_PAYMENT", "CANCELLED"].includes(o.status));
        return [c.id, c.name, c.email ?? "", c.phone, c.address, c.unit, c.postal, c.birthday, c.tags.split("|").join(", "), c.marketing ? "yes" : "no", c.passwordHash ? "yes" : "no", c.status, c.statusReason, c.orders.length, d(paid.reduce((a, o) => a + o.total, 0)), sg(c.createdAt)];
      }),
    ]);
  }
  const u = new URL(req.url);
  const from = u.searchParams.get("from"), to = u.searchParams.get("to");
  const range = {
    ...(from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? { gte: new Date(`${from}T00:00:00+08:00`) } : {}),
    ...(to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? { lt: new Date(new Date(`${to}T00:00:00+08:00`).getTime() + 86400_000) } : {}),
  };
  const orders = await db.order.findMany({ where: Object.keys(range).length ? { createdAt: range } : {}, orderBy: { id: "asc" }, include: { lines: true } });
  return csvResponse(`drinq-orders-${stamp}.csv`, [
    ["number", "placed", "status", "test", "name", "email", "phone", "address", "unit", "postal", "delivery", "date", "slot", "payment", "items", "subtotal", "delivery_fee", "discount_code", "code_discount", "points_used", "points_discount", "total", "paid_at"],
    ...orders.map((o) => [o.number, sg(o.createdAt), o.status, o.isTest ? "yes" : "", o.name, o.email, o.phone, o.address, o.unit, o.postal, o.deliveryLabel, o.deliveryDate, o.deliverySlot, o.paymentMethod,
      o.lines.map((l) => `${l.qty} x ${l.name}${l.sku ? ` [${l.sku}]` : ""}`).join("; "), d(o.subtotal), d(o.deliveryFee), o.couponCode, d(o.couponDiscount), o.pointsUsed, d(o.pointsDiscount), d(o.total), sg(o.paidAt)]),
  ]);
}
