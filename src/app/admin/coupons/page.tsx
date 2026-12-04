import type { Metadata } from "next";
import Link from "next/link";
import { couponText } from "@/lib/coupons";
import { db } from "@/lib/db";
import { todaySG } from "@/lib/delivery";
import { money } from "@/lib/money";
import { deleteCoupon, saveCoupon } from "./actions";

export const metadata: Metadata = { title: "Discount codes" };

const ERR: Record<string, string> = {
  code: "Codes are 3–40 letters, numbers, - or _ (no spaces).",
  percent: "A percentage must be between 1 and 100.",
  amount: "Enter the amount off in dollars, e.g. 15.",
  dates: "The end date is before the start date.",
  taken: "Another discount already uses this code.",
};

export default async function Coupons({ searchParams }: { searchParams: Promise<{ edit?: string; saved?: string; deleted?: string; error?: string; new?: string }> }) {
  const sp = await searchParams;
  const [coupons, used] = await Promise.all([
    db.coupon.findMany({ orderBy: [{ active: "desc" }, { createdAt: "desc" }] }),
    db.order.groupBy({ by: ["couponCode"], where: { couponCode: { not: "" }, status: { not: "CANCELLED" } }, _count: true, _sum: { couponDiscount: true, total: true } }),
  ]);
  const usage = (code: string) => used.find((u) => u.couponCode === code);
  const today = todaySG();
  const state = (c: (typeof coupons)[number]) =>
    !c.active ? "Off" : c.startsOn && today < c.startsOn ? `Starts ${c.startsOn}` : c.endsOn && today > c.endsOn ? "Expired"
      : c.maxUses && (usage(c.code)?._count ?? 0) >= c.maxUses ? "Used up" : "Active";
  const editing = sp.edit ? coupons.find((c) => c.id === Number(sp.edit)) : undefined;
  const showForm = !!editing || sp.new !== undefined || !!sp.error;
  const v = editing ?? { id: 0, code: "", type: "percent", value: 10, minSpend: 0, startsOn: "", endsOn: "", maxUses: 0, oncePerCustomer: false, active: true, note: "" };

  return (
    <div className="wrap admin">
      {sp.saved && <div className="notice">Discount code saved.</div>}
      {sp.deleted && <div className="notice">Discount code deleted.</div>}
      {sp.error && ERR[sp.error] && <div className="notice bad">{ERR[sp.error]}</div>}
      {!showForm && <p style={{ marginBottom: 14 }}><Link className="btn btn-sm" href="/admin/coupons?new">+ Add discount code</Link></p>}

      {showForm && (
        <form action={saveCoupon} className="panel">
          <h2>{editing ? `Edit ${editing.code}` : "New discount code"}</h2>
          <input type="hidden" name="id" value={v.id || ""} />
          <div className="fields">
            <div className="field"><label htmlFor="c-code">Code customers type</label><input id="c-code" name="code" defaultValue={v.code} placeholder="e.g. WELCOME10" required style={{ textTransform: "uppercase" }} /></div>
            <div className="field"><label htmlFor="c-type">Discount</label>
              <select id="c-type" name="type" className="sel" defaultValue={v.type}>
                <option value="percent">% off the products</option><option value="amount">$ off the products</option><option value="freeship">Free delivery</option>
              </select></div>
            <div className="field"><label htmlFor="c-value">How much (% or $; not used for free delivery)</label><input id="c-value" name="value" inputMode="decimal" defaultValue={v.type === "amount" ? (v.value / 100).toFixed(2) : v.value || ""} /></div>
            <div className="field"><label htmlFor="c-min">Minimum spend $ (products, before delivery)</label><input id="c-min" name="minSpend" inputMode="decimal" defaultValue={v.minSpend ? (v.minSpend / 100).toFixed(2) : ""} placeholder="None" /></div>
            <div className="field"><label htmlFor="c-start">Starts</label><input id="c-start" name="startsOn" type="date" defaultValue={v.startsOn} /></div>
            <div className="field"><label htmlFor="c-end">Ends (last day it works)</label><input id="c-end" name="endsOn" type="date" defaultValue={v.endsOn} /></div>
            <div className="field"><label htmlFor="c-max">Total uses allowed</label><input id="c-max" name="maxUses" inputMode="numeric" defaultValue={v.maxUses || ""} placeholder="No limit" /></div>
            <div className="field"><label htmlFor="c-note">Note for staff</label><input id="c-note" name="note" defaultValue={v.note} placeholder="e.g. Instagram giveaway, Dec" /></div>
          </div>
          <label className="agree"><input type="checkbox" className="check" name="oncePerCustomer" defaultChecked={v.oncePerCustomer} /><span>Once per customer (by email)</span></label>
          <label className="agree"><input type="checkbox" className="check" name="active" defaultChecked={v.active} /><span>On (customers can use it)</span></label>
          <p style={{ marginTop: 14, display: "flex", gap: 10 }}><button className="btn">Save code</button><Link className="btn btn-line" href="/admin/coupons">Cancel</Link></p>
        </form>
      )}

      {coupons.length ? (
        <table className="atable">
          <thead><tr><th>Code</th><th>Gives</th><th>Dates</th><th>Used</th><th>Sales with it</th><th>Status</th><th></th></tr></thead>
          <tbody>{coupons.map((c) => {
            const u = usage(c.code);
            return (
              <tr key={c.id}>
                <td><b>{c.code}</b>{c.note && <small><br />{c.note}</small>}</td>
                <td>{couponText(c)}{c.oncePerCustomer && <small><br />once per customer</small>}</td>
                <td><small>{c.startsOn || "now"} → {c.endsOn || "no end"}</small></td>
                <td>{u?._count ?? 0}{c.maxUses ? ` of ${c.maxUses}` : ""}</td>
                <td>{money(u?._sum.total ?? 0)}<small><br />−{money(u?._sum.couponDiscount ?? 0)} given</small></td>
                <td><span className={`spill ${state(c) === "Active" ? "s-PAID" : "s-CANCELLED"}`}>{state(c)}</span></td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <Link className="u" href={`/admin/coupons?edit=${c.id}`}>Edit</Link>{" · "}
                  <Link className="u" href={`/admin/orders?q=${encodeURIComponent(c.code)}`}>Orders</Link>
                  <form action={deleteCoupon} style={{ display: "inline" }}><input type="hidden" name="id" value={c.id} />{" · "}<button className="u linkbtn" style={{ marginLeft: 0 }}>Delete</button></form>
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      ) : !showForm && <p>No discount codes yet. Make one for a promotion, a newsletter or a giveaway.</p>}
    </div>
  );
}
