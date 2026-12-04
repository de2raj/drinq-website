import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Activity log" };
const PER = 100;
const when = (d: Date) => d.toLocaleString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export default async function Activity({ searchParams }: { searchParams: Promise<{ who?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const who = sp.who === undefined || sp.who === "" ? undefined : Number(sp.who);
  const where = {
    ...(who !== undefined && !Number.isNaN(who) ? { staffId: who } : {}),
    ...(sp.q ? { action: { contains: sp.q } } : {}),
  };
  const [rows, total, staff] = await Promise.all([
    db.activityLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER }),
    db.activityLog.count({ where }),
    db.staff.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const link = (p: number) => `/admin/activity?${new URLSearchParams({ ...(sp.who ? { who: sp.who } : {}), ...(sp.q ? { q: sp.q } : {}), page: String(p) })}`;
  return (
    <div className="wrap admin">
      <h2 className="display atitle">Activity log</h2>
      <form className="afilter" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <select name="who" className="sel" defaultValue={sp.who ?? ""} aria-label="Who">
          <option value="">Everyone</option><option value="0">Owner (built-in)</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search, e.g. DQ1234 or Failed" aria-label="Search" />
        <button className="btn btn-sm">Filter</button>
        {(sp.who || sp.q) && <Link className="u" href="/admin/activity" style={{ alignSelf: "center" }}>Clear</Link>}
      </form>
      <p className="small" style={{ marginBottom: 10 }}>{total} entr{total === 1 ? "y" : "ies"}. Sign-ins, wrong passwords and every change made in admin are kept here.</p>
      <table className="atable alog">
        <thead><tr><th>When</th><th>Who</th><th>What</th><th>IP</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td className="when">{when(r.createdAt)}</td>
            <td>{r.staffName || (r.staffId === 0 && !r.action.startsWith("Failed") ? "Owner" : "—")}</td>
            <td>{r.href ? <Link className="u" href={r.href}>{r.action}</Link> : r.action}</td>
            <td><small>{r.ip}</small></td>
          </tr>
        ))}</tbody>
      </table>
      <p style={{ marginTop: 14, display: "flex", gap: 10 }}>
        {page > 1 && <Link className="btn btn-sm btn-line" href={link(page - 1)}>← Newer</Link>}
        {page * PER < total && <Link className="btn btn-sm btn-line" href={link(page + 1)}>Older →</Link>}
      </p>
    </div>
  );
}
