import { csvResponse } from "@/lib/csv";
import { rangeOf, salesReport } from "@/lib/reports";
import { can } from "@/lib/roles";
import { currentStaff } from "@/lib/staff";

const d = (c: number) => (c / 100).toFixed(2);

/** Reports → Download CSV: one row per day, then best sellers. */
export async function GET(req: Request) {
  const me = await currentStaff();
  if (!me) return new Response("Sign in first", { status: 401 });
  if (!can(me.role, "reports")) return new Response("No access", { status: 403 });
  const u = new URL(req.url);
  const { from, to } = rangeOf("custom", u.searchParams.get("from") ?? "", u.searchParams.get("to") ?? "");
  const s = await salesReport(from, to, u.searchParams.get("test") === "1");
  return csvResponse(`drinq-sales-${from}-to-${to}.csv`, [
    ["date", "paid_orders", "sales"],
    ...s.days.map((x) => [x.day, x.orders, d(x.sales)]),
    ["total", s.orders, d(s.sales)],
    [],
    ["product", "qty", "sales"],
    ...s.products.map((p) => [p.name, p.qty, d(p.sales)]),
  ]);
}
