import type { Metadata } from "next";
import Link from "next/link";
import { everyProduct } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { todaySG } from "@/lib/delivery";
import { money } from "@/lib/money";
import { isErpSku } from "@/lib/erp-skus";
import { PAID_STATUSES, statusLabel } from "@/lib/order-status";
import { productChecks } from "@/lib/seo";
import { getSetting } from "@/lib/settings";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };
export const dynamic = "force-dynamic";

const SG = 8 * 3600_000;
/** Start of today in Singapore, as a real time. */
const sgMidnight = (daysAgo = 0) => new Date(Date.parse(todaySG() + "T00:00:00Z") - SG - daysAgo * 86400_000);

export default async function Dashboard() {
  const today = sgMidnight();
  const weekAgo = sgMidnight(6);
  const [orders, products, recent, byStatus] = await Promise.all([
    db.order.findMany({ where: { createdAt: { gte: weekAgo } }, select: { total: true, status: true, createdAt: true, isTest: true } }),
    everyProduct(),
    db.order.findMany({ orderBy: { id: "desc" }, take: 8 }),
    db.order.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: string) => byStatus.find((b) => b.status === s)?._count ?? 0;
  const paid = (o: { status: string }) => PAID_STATUSES.includes(o.status as never);
  const todays = orders.filter((o) => o.createdAt >= today);
  const salesToday = todays.filter(paid).reduce((a, o) => a + o.total, 0);
  const salesWeek = orders.filter(paid).reduce((a, o) => a + o.total, 0);

  // Best sellers, last 30 days (paid orders).
  const top = await db.orderLine.groupBy({
    by: ["name"], _sum: { qty: true, lineTotal: true },
    where: { order: { createdAt: { gte: sgMidnight(29) }, status: { in: PAID_STATUSES } } },
    orderBy: { _sum: { qty: "desc" } }, take: 5,
  });

  const shown = products.filter((p) => p.active);
  const seo = await getSetting("seo");
  const staleUnpaid = await db.order.count({ where: { status: "AWAITING_PAYMENT", createdAt: { lt: today } } });
  const attention = ([
    [count("PAID") + count("PREPARING"), "paid orders to prepare", "/admin/orders?s=todo", "red"],
    [staleUnpaid, "orders from before today still unpaid (send the payment link again)", "/admin/orders?s=AWAITING_PAYMENT", "yellow"],
    [shown.filter((p) => !p.inStock).length, "products sold out", "/admin/products?f=out", "yellow"],
    [shown.filter((p) => !p.image).length, "products without a photo", "/admin/products", "yellow"],
    [shown.filter((p) => !isErpSku(p.sku)).length, "products not in the ERP", "/admin/products?f=noerp", "yellow"],
    [shown.filter((p) => productChecks(p, seo).label === "Needs work").length, "products need SEO work", "/admin/seo", "yellow"],
  ] as [number, string, string, string][]).filter(([n]) => n > 0);

  const tiles: [string, string | number, string, string][] = [
    ["Sales today", money(salesToday), `${todays.length} ${todays.length === 1 ? "order" : "orders"} today`, "/admin/orders"],
    ["Sales, last 7 days", money(salesWeek), `${orders.length} ${orders.length === 1 ? "order" : "orders"}`, "/admin/orders"],
    ["Awaiting payment", count("AWAITING_PAYMENT"), "not paid yet", "/admin/orders?s=AWAITING_PAYMENT"],
    ["To prepare", count("PAID") + count("PREPARING"), "paid, not sent", "/admin/orders?s=todo"],
    ["Out / ready", count("OUT_FOR_DELIVERY") + count("READY_FOR_COLLECTION"), "on the way or to collect", "/admin/orders?s=out"],
    ["Sold out", products.filter((p) => p.active && !p.inStock).length, `of ${products.filter((p) => p.active).length} products`, "/admin/products?f=out"],
  ];

  return (
    <div className="wrap admin">
      <div className="tiles4">
        {tiles.map(([label, value, sub, href]) => (
          <Link key={label} href={href} className="kpi"><span>{label}</span><b>{value}</b><small>{sub}</small></Link>
        ))}
      </div>

      {attention.length > 0 && (
        <section className="panel attn">
          <h2>Needs attention</h2>
          <div className="olist">
            {attention.map(([n, text, href, level]) => (
              <Link key={href + text} href={href} className="orow"><span><i className={`adot ${level}`} />{n} {text}</span><span className="u">Fix →</span></Link>
            ))}
          </div>
        </section>
      )}

      <div className="dash2">
        <section className="panel">
          <div className="phead"><h2>Latest orders</h2><Link className="u" href="/admin/orders">All orders</Link></div>
          {recent.length ? (
            <div className="olist">
              {recent.map((o) => (
                <Link key={o.id} href={`/admin/orders/${o.id}`} className="orow">
                  <span><b>{o.number}</b>{o.isTest && <i className="ttag">TEST</i>}<small>{o.name} · {o.deliveryLabel || "Delivery"}</small></span>
                  <span className={`spill s-${o.status}`}>{statusLabel(o.status)}</span>
                  <b>{money(o.total)}</b>
                </Link>
              ))}
            </div>
          ) : <p>No orders yet.</p>}
        </section>
        <section className="panel">
          <div className="phead"><h2>Best sellers</h2><small>last 30 days</small></div>
          {top.length ? (
            <ol className="toplist">{top.map((t) => <li key={t.name}><span>{t.name}</span><b>{t._sum.qty} sold</b></li>)}</ol>
          ) : <p>Appears once orders are paid.</p>}
          <div className="qlinks">
            <Link className="btn btn-sm btn-yellow" href="/admin/products/new">+ Add product</Link>
            <Link className="btn btn-sm btn-line" href="/admin/settings">Delivery &amp; payments</Link>
            <Link className="btn btn-sm btn-line" href="/admin/settings#homepage">Homepage</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
