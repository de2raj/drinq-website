import type { Metadata } from "next";
import { MediaUpload } from "@/components/MediaUpload";
import { CopyLink } from "@/components/AdminButtons";
import { db } from "@/lib/db";
import { deleteMedia, saveAlt } from "./actions";

export const metadata: Metadata = { title: "Media" };
export const dynamic = "force-dynamic";

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

/** Media library: pictures for pages, blog posts and the homepage. */
export default async function Media() {
  const items = await db.media.findMany({ orderBy: { id: "desc" } });
  return (
    <div className="wrap admin">
      <MediaUpload />
      <p className="small" style={{ margin: "0 0 14px" }}>{items.length} {items.length === 1 ? "picture" : "pictures"}. Copy a picture&apos;s address to use it as a page cover, in a blog post or as a homepage slide. Alt text describes the picture for Google and screen readers.</p>
      <div className="mgrid">
        {items.map((m) => (
          <div key={m.id} className="mcard">
            <a href={`/img/${m.imageId}`} target="_blank" rel="noopener" className="mimg"><img src={`/img/${m.imageId}`} alt={m.alt} loading="lazy" /></a>
            <b title={m.name}>{m.name}</b>
            <small>{kb(m.size)} · {m.createdAt.toLocaleDateString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "short" })}</small>
            <form action={saveAlt} className="malt">
              <input type="hidden" name="id" value={m.id} />
              <input name="alt" defaultValue={m.alt} placeholder="Alt text" aria-label="Alt text" />
              <button className="btn btn-sm btn-line">Save</button>
            </form>
            <div className="mbtns">
              <CopyLink url={`/img/${m.imageId}`} />
              <form action={deleteMedia}><input type="hidden" name="id" value={m.id} /><button className="btn btn-sm btn-line">Delete</button></form>
            </div>
          </div>
        ))}
        {!items.length && <p className="empty">No pictures yet. Upload some above.</p>}
      </div>
    </div>
  );
}
