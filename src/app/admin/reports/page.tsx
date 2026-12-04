import type { Metadata } from "next";
import Link from "next/link";
import { money } from "@/lib/money";
import { RANGES, rangeOf, salesReport } from "@/lib/reports";

export const metadata: Metadata = { title: "Reports" };
type SP = { r?: string; from?: string; to?: string; test?: string };
const nice = (ymd: string) => new Date(ymd + "T00:00:00Z").toLocaleDateString("en-SG", { day: "numeric", month: "short", timeZone: "UTC" });

function Bars({ rows }: { rows: { name: string; sales: number; extra: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.sales));
  return (
    <div className="rbars">
      {rows.map((r) => (
        <div key={r.name} className="rbar">
          <span className="rbn">{r.name}</span>
          <span className="rbt"><i style={{ width: `${(r.sales / max) * 100}%` }} /></span>
          <b>{money(r.sales)}</b><small>{r.extra}</small>
        </div>
      ))}
      {!rows.length && <p className="small">Nothing in this period.</p>}
    </div>
  );
}

export default async function Reports({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const r = RANGES.some(([k]) => k === sp.r) ? sp.r! : "7d";
  const withTest = sp.test === "1";
  const { from, to } = rangeOf(r, sp.from, sp.to);
  const s = await salesReport(from, to, withTest);
  const max = Math.max(1, ...s.days.map((d) => d.sales));
  const qs = (o: Partial<SP>) => `/admin/reports?${new URLSearchParams(Object.entries({ r, ...(r === "custom" ? { from, to } : {}), ...(withTest ? { test: "1" } : {}), ...o }).filter(([, v]) => v) as [string, string][])}`;
  const kpis: [string, string, string][] = [
    ["Sales", money(s.sales), `${s.orders} paid order${s.orders === 1 ? "" : "s"}`],
    ["Average order", money(s.orders ? Math.round(s.sales / s.orders) : 0), `${s.items} bottles & items`],
    ["Discounts given", money(s.codeDiscounts + s.pointsDiscounts), `codes ${money(s.codeDiscounts)} · points ${money(s.pointsDiscounts)}`],
    ["New customers", String(s.newCustomers), `delivery fees ${money(s.deliveryFees)}`],
  ];

  return (
    <div className="wrap admin">
      <div className="chips">
        {RANGES.filter(([k]) => k !== "custom").map(([k, label]) => <Link key={k} className="chip" aria-pressed={r === k} href={qs({ r: k, from: "", to: "" })}>{label}</Link>)}
      </div>
      <form className="rform2" action="/admin/reports">
        <input type="hidden" name="r" value="custom" />
        <label>From <input type="date" name="from" defaultValue={from} /></label>
        <label>To <input type="date" name="to" defaultValue={to} /></label>
        <label className="ac"><input type="checkbox" className="check" name="test" value="1" defaultChecked={withTest} />Include test orders</label>
        <button className="btn btn-sm">Show</button>
        <a className="btn btn-sm btn-line" href={`/admin/reports/csv?from=${from}&to=${to}${withTest ? "&test=1" : ""}`}>Download CSV</a>
      </form>
      <p className="acount">{nice(from)} – {nice(to)} · paid orders only{withTest ? " (test orders included)" : ""}.</p>

      <div className="tiles4">{kpis.map(([k, v, sub]) => <div key={k} className="kpi"><span>{k}</span><b>{v}</b><small>{sub}</small></div>)}</div>

      <section className="panel">
        <h2>Sales by day</h2>
        <div className="rdays" style={{ gridTemplateColumns: `repeat(${s.days.length}, minmax(0, 1fr))` }}>
          {s.days.map((d) => (
            <div key={d.day} className="rday" title={`${nice(d.day)}: ${money(d.sales)} · ${d.orders} order${d.orders === 1 ? "" : "s"}`}>
              <i style={{ height: `${(d.sales / max) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="rdaylab"><span>{nice(from)}</span><span>{money(max)} best day</span><span>{nice(to)}</span></div>
      </section>

      <div className="dash2">
        <section className="panel"><h2>Best sellers</h2><Bars rows={s.products.map((p) => ({ name: p.name, sales: p.sales, extra: `${p.qty} sold` }))} /></section>
        <section className="panel"><h2>By section</h2><Bars rows={s.sections.map((p) => ({ name: p.name, sales: p.sales, extra: `${p.qty} sold` }))} /></section>
        <section className="panel"><h2>Payment methods</h2><Bars rows={s.payments.map((p) => ({ name: p.name, sales: p.sales, extra: `${p.orders} orders` }))} /></section>
        <section className="panel"><h2>Delivery options</h2><Bars rows={s.delivery.map((p) => ({ name: p.name, sales: p.sales, extra: `${p.orders} orders` }))} /></section>
        <section className="panel"><h2>Discount codes</h2><Bars rows={s.codes.map((p) => ({ name: p.name, sales: p.sales, extra: `${p.orders} orders` }))} /></section>
      </div>
    </div>
  );
}
