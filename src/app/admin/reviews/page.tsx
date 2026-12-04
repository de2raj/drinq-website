import type { Metadata } from "next";
import Link from "next/link";
import { Stars } from "@/components/Reviews";
import { everyProduct } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { deleteReview, saveReply, setReviewStatus } from "./actions";

export const metadata: Metadata = { title: "Reviews" };
const TABS = [["pending", "Waiting"], ["approved", "Approved"], ["hidden", "Hidden"]] as const;
const when = (d: Date) => d.toLocaleString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function Reviews({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const sp = await searchParams;
  const s = TABS.some(([k]) => k === sp.s) ? sp.s! : "pending";
  const [rows, counts, products] = await Promise.all([
    db.review.findMany({ where: { status: s }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.review.groupBy({ by: ["status"], _count: true }),
    everyProduct(),
  ]);
  const prod = new Map(products.map((p) => [p.id, p]));
  const n = (k: string) => counts.find((c) => c.status === k)?._count ?? 0;
  const btn = (id: number, status: string, label: string, cls = "btn-line") => (
    <form action={setReviewStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} /><button className={`btn btn-sm ${cls}`}>{label}</button></form>
  );

  return (
    <div className="wrap admin">
      <div className="chips">
        {TABS.map(([k, label]) => <Link key={k} className="chip" aria-pressed={s === k} href={`/admin/reviews${k === "pending" ? "" : `?s=${k}`}`}>{label} <b>{n(k)}</b></Link>)}
      </div>
      {!rows.length && <p style={{ marginTop: 14 }}>{s === "pending" ? "No reviews waiting. New reviews from the shop appear here for you to approve." : "None."}</p>}
      <div className="alist" style={{ marginTop: 14 }}>
        {rows.map((r) => {
          const p = prod.get(r.productId);
          return (
            <section key={r.id} className="panel arev">
              <div className="arevhead">
                <Stars n={r.rating} size={18} />
                <span><b>{r.name}</b>{r.verified && <i className="ttag" style={{ background: "var(--yellow)", color: "var(--ink)" }}>VERIFIED BUYER</i>} · {when(r.createdAt)}</span>
                {p && <Link className="u" href={`/p/${p.slug}#reviews`} target="_blank">{p.name} ↗</Link>}
              </div>
              {r.title && <h3>{r.title}</h3>}
              <p>{r.body}</p>
              <form action={saveReply} className="arevreply">
                <input type="hidden" name="id" value={r.id} />
                <input name="reply" defaultValue={r.reply ?? ""} placeholder="Reply as DRINQ (optional, shown under the review)" aria-label="Reply" />
                <button className="btn btn-sm btn-line">Save reply</button>
              </form>
              <div className="pubbtns">
                {s !== "approved" && btn(r.id, "approved", "Approve", "")}
                {s !== "hidden" && btn(r.id, "hidden", "Hide")}
                {s !== "pending" && btn(r.id, "pending", "Back to waiting")}
                <form action={deleteReview}><input type="hidden" name="id" value={r.id} /><button className="btn btn-sm btn-line">Delete</button></form>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
