import "server-only";
import { everyProduct, sectionOf } from "./catalogue";
import { db } from "./db";
import { todaySG } from "./delivery";
import { PAID_STATUSES } from "./order-status";

const DAY = 86400_000;
const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const startOf = (ymd: string) => new Date(`${ymd}T00:00:00+08:00`);

export const RANGES = [["7d", "Last 7 days"], ["30d", "Last 30 days"], ["month", "This month"], ["lastmonth", "Last month"], ["year", "This year"], ["custom", "Custom"]] as const;

/** A preset or custom range → first and last day (Singapore dates, inclusive). */
export function rangeOf(r: string, from?: string, to?: string): { from: string; to: string } {
  const t = todaySG();
  const ok = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (r === "custom" && ok(from) && ok(to)) return from! <= to! ? { from: from!, to: to! } : { from: to!, to: from! };
  if (r === "30d") return { from: addDays(t, -29), to: t };
  if (r === "month") return { from: t.slice(0, 8) + "01", to: t };
  if (r === "lastmonth") { const end = addDays(t.slice(0, 8) + "01", -1); return { from: end.slice(0, 8) + "01", to: end }; }
  if (r === "year") return { from: t.slice(0, 5) + "01-01", to: t };
  return { from: addDays(t, -6), to: t };
}

/** Sales figures for paid orders placed in the range (test orders left out unless asked). */
export async function salesReport(from: string, to: string, withTest = false) {
  const orders = await db.order.findMany({
    where: { createdAt: { gte: startOf(from), lt: startOf(addDays(to, 1)) }, status: { in: PAID_STATUSES }, ...(withTest ? {} : { isTest: false }) },
    include: { lines: true },
  });
  const products = new Map((await everyProduct()).map((p) => [p.id, p]));
  const { getSections } = await import("./categories");
  const sections = await getSections(true);
  const sum = (f: (o: (typeof orders)[number]) => number) => orders.reduce((a, o) => a + f(o), 0);

  const days: { day: string; sales: number; orders: number }[] = [];
  for (let d = from; d <= to && days.length < 400; d = addDays(d, 1)) days.push({ day: d, sales: 0, orders: 0 });
  const dayOf = (t: Date) => new Date(t.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
  for (const o of orders) { const x = days.find((d) => d.day === dayOf(o.createdAt)); if (x) { x.sales += o.total; x.orders++; } }

  const group = <K extends string>(keyOf: (l: (typeof orders)[number]["lines"][number]) => K) => {
    const m = new Map<K, { qty: number; sales: number }>();
    for (const o of orders) for (const l of o.lines) { const k = keyOf(l); const v = m.get(k) ?? { qty: 0, sales: 0 }; v.qty += l.qty; v.sales += l.lineTotal; m.set(k, v); }
    return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.sales - a.sales);
  };
  const by = (key: (o: (typeof orders)[number]) => string) => {
    const m = new Map<string, { orders: number; sales: number }>();
    for (const o of orders) { const k = key(o) || "—"; const v = m.get(k) ?? { orders: 0, sales: 0 }; v.orders++; v.sales += o.total; m.set(k, v); }
    return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.sales - a.sales);
  };
  const newCustomers = await db.customer.count({ where: { createdAt: { gte: startOf(from), lt: startOf(addDays(to, 1)) } } });

  return {
    from, to, days,
    sales: sum((o) => o.total), orders: orders.length, items: sum((o) => o.lines.reduce((a, l) => a + l.qty, 0)),
    productSales: sum((o) => o.subtotal), deliveryFees: sum((o) => o.deliveryFee),
    codeDiscounts: sum((o) => o.couponDiscount), pointsDiscounts: sum((o) => o.pointsDiscount), newCustomers,
    products: group((l) => l.name).slice(0, 25),
    sections: group((l) => { const p = products.get(l.productId); return (p && sectionOf(p, sections).section?.name) || "Other"; }),
    payments: by((o) => o.paymentMethod),
    delivery: by((o) => o.deliveryLabel),
    codes: by((o) => o.couponCode).filter((c) => c.name !== "—"),
  };
}
