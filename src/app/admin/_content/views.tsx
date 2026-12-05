import Link from "next/link";
import { notFound } from "next/navigation";
import { PostEditor, type PostInit } from "@/components/PostEditor";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { deletePost } from "./actions";

const LABEL = { page: ["Pages", "page", "/admin/pages"], post: ["Blog posts", "post", "/admin/posts"] } as const;

/** Admin list of pages or blog posts. */
export async function PostList({ type, q, f }: { type: "page" | "post"; q: string; f: string }) {
  const [, one, base] = LABEL[type];
  const all = await db.post.findMany({ where: { type }, orderBy: { updatedAt: "desc" } });
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = all.filter((p) => (f === "all" || p.status === f) && words.every((w) => `${p.title} ${p.slug}`.toLowerCase().includes(w)));
  const d = (x: Date) => x.toLocaleDateString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "short", year: "numeric" });
  const href = (k: string) => `${base}?${new URLSearchParams({ ...(k !== "all" ? { f: k } : {}), ...(q ? { q } : {}) })}`;
  return (
    <div className="wrap admin">
      <div className="atool">
        <form className="asearch" action={base}>
          <input name="q" defaultValue={q} placeholder={`Search ${one}s`} aria-label={`Search ${one}s`} />
          <button className="btn btn-sm">Search</button>
        </form>
        <Link className="btn btn-sm" href={`${base}/new`}>+ Add new {one}</Link>
      </div>
      <div className="chips">
        {[["all", "All"], ["published", "Published"], ["draft", "Drafts"]].map(([k, l]) => (
          <Link key={k} className="chip" aria-pressed={f === k} href={href(k)}>{l} <b>{all.filter((p) => k === "all" || p.status === k).length}</b></Link>
        ))}
      </div>
      <div className="olist big">
        {list.length > 0 && <div className="ohdr orow prow3"><span>Title</span><span>Address</span><span>Status</span><span>Updated</span></div>}
        {list.map((p) => (
          <Link key={p.id} href={`${base}/${p.id}`} className="orow prow3">
            <span className="ocell"><b>{p.title}</b>{p.noindex && <small>Hidden from Google</small>}</span>
            <span className="ocell"><small>{type === "post" ? `/blog/${p.slug}` : `/${p.slug}`}</small></span>
            <span className={`spill ${p.status === "published" ? "s-PAID" : "s-AWAITING_PAYMENT"}`}>{p.status === "published" ? "Published" : "Draft"}</span>
            <span className="ocell"><small>{d(p.updatedAt)}</small></span>
          </Link>
        ))}
        {!list.length && <p className="empty">No {one}s here yet.</p>}
      </div>
    </div>
  );
}

/** Admin editor screen for a new or existing page / post. */
export async function PostEdit({ type, id, saved }: { type: "page" | "post"; id?: number; saved: boolean }) {
  const [, one, base] = LABEL[type];
  const p = id ? await db.post.findUnique({ where: { id } }) : null;
  if (id && (!p || p.type !== type)) notFound();
  const seo = await getSetting("seo");
  const init: PostInit = {
    id: p?.id, type, title: p?.title ?? "", slug: p?.slug ?? "", status: p?.status ?? "draft", excerpt: p?.excerpt ?? "", content: p?.content ?? "", cover: p?.cover ?? "",
    seoTitle: p?.seoTitle ?? "", seoDescription: p?.seoDescription ?? "", focusKeyword: p?.focusKeyword ?? "", noindex: p?.noindex ?? false,
  };
  return (
    <div className="wrap admin">
      <div className="ohead"><div><Link className="u" href={base}>← All {one}s</Link><h2 className="display atitle">{p ? `Edit ${one}` : `New ${one}`}</h2></div></div>
      {p?.type === "page" && p.slug === "delivery" && (
        <div className="notice">
          The delivery options (names, prices, rules and the collection address) fill in by themselves where you put the line <code>[delivery options]</code>.
          Change those in <Link className="u" href="/admin/settings">Settings → Delivery</Link>. Keep the web address as &quot;delivery&quot;.
        </div>
      )}
      <PostEditor init={init} titleSuffix={seo.titleSuffix} saved={saved} />
      {p && (
        <form action={deletePost} className="pdel">
          <input type="hidden" name="id" value={p.id} />
          <button className="btn btn-sm btn-line">Delete this {one}</button>
        </form>
      )}
    </div>
  );
}
