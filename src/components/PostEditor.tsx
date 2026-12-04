"use client";
import { marked } from "marked";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { savePost, uploadMedia, type PostFormState } from "@/app/admin/_content/actions";

export type PostInit = {
  id?: number; type: "page" | "post"; title: string; slug: string; status: string; excerpt: string; content: string; cover: string;
  seoTitle: string; seoDescription: string; focusKeyword: string; noindex: boolean;
};

const plain = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*_>`~-]+/g, " ").replace(/\s+/g, " ").trim();

/** WordPress-style editor for pages and blog posts: toolbar, live preview, cover picture, publish box and SEO. */
export function PostEditor({ init, titleSuffix, saved }: { init: PostInit; titleSuffix: string; saved: boolean }) {
  const [state, action, busy] = useActionState<PostFormState, FormData>(savePost, {});
  const v = { ...init, ...(state.values ?? {}) } as PostInit & Record<string, string>;
  const [title, setTitle] = useState(v.title);
  const [slug, setSlug] = useState(v.slug);
  const [content, setContent] = useState(v.content);
  const [cover, setCover] = useState(v.cover);
  const [seo, setSeo] = useState({ seoTitle: v.seoTitle, seoDescription: v.seoDescription ?? "", focusKeyword: v.focusKeyword });
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [upMsg, setUpMsg] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const isPost = init.type === "post";
  const path = isPost ? `/blog/${slug || "new-post"}` : `/${slug || "new-page"}`;

  // Wrap the selection (or insert at the cursor) in the textarea.
  const wrap = (before: string, after = "", placeholder = "") => {
    const t = box.current; if (!t) return;
    const s = t.selectionStart, e = t.selectionEnd, sel = content.slice(s, e) || placeholder;
    const next = content.slice(0, s) + before + sel + after + content.slice(e);
    setContent(next);
    requestAnimationFrame(() => { t.focus(); t.setSelectionRange(s + before.length, s + before.length + sel.length); });
  };
  const line = (prefix: string) => {
    const t = box.current; if (!t) return;
    const s = content.lastIndexOf("\n", t.selectionStart - 1) + 1;
    setContent(content.slice(0, s) + prefix + content.slice(s));
  };
  const upload = async (file: File, into: "content" | "cover") => {
    setUpMsg("Uploading…");
    const fd = new FormData(); fd.set("file", file); fd.set("alt", title);
    const r = await uploadMedia(fd);
    if (r.error || !r.url) { setUpMsg(r.error ?? "Upload failed."); return; }
    setUpMsg("Added to the media library.");
    if (into === "cover") setCover(r.url); else wrap(`![${title || "picture"}](${r.url})\n`, "", "");
  };

  const seoTitleFull = (() => { const t = seo.seoTitle.trim() || title; return titleSuffix && !t.includes(titleSuffix) ? `${t} ${titleSuffix}` : t; })();
  const desc = (() => { const d = seo.seoDescription.trim() || plain(v.excerpt || content); return d.length <= 158 ? d : d.slice(0, 157).replace(/\s+\S*$/, "") + "…"; })();
  const kw = seo.focusKeyword.trim().toLowerCase();
  const words = plain(content).split(" ").filter(Boolean).length;
  const checks = [
    { ok: !!kw, text: kw ? `Focus keyword: "${seo.focusKeyword.trim()}"` : "Add a focus keyword" },
    ...(kw ? [{ ok: seoTitleFull.toLowerCase().includes(kw), text: "Keyword in the SEO title" }, { ok: desc.toLowerCase().includes(kw), text: "Keyword in the meta description" }, { ok: plain(content).toLowerCase().includes(kw), text: "Keyword in the text" }] : []),
    { ok: seoTitleFull.length >= 30 && seoTitleFull.length <= 65, text: `SEO title length ${seoTitleFull.length} (aim 30–60)` },
    { ok: desc.length >= 110 && desc.length <= 160, text: `Meta description length ${desc.length} (aim 120–155)` },
    { ok: words >= (isPost ? 300 : 80), text: `${words} words (aim ${isPost ? "300+" : "80+"})` },
    { ok: /^##\s/m.test(content), text: "Uses sub-headings (##)" },
    { ok: /!\[/.test(content) || !!cover, text: "Has a picture" },
  ];
  const good = checks.filter((c) => c.ok).length;

  return (
    <form action={action} className="ped">
      <input type="hidden" name="id" value={init.id ?? ""} />
      <input type="hidden" name="type" value={init.type} />
      <input type="hidden" name="content" value={content} />
      <input type="hidden" name="cover" value={cover} />
      {saved && !state.error && <div className="notice">Saved.</div>}
      {state.error && <div className="notice bad">{state.error}</div>}
      <div className="pedgrid">
        <div>
          <input className="ptitle" name="title" value={title} onChange={(e) => { setTitle(e.target.value); if (!init.id && !v.slug) setSlug(""); }} placeholder={isPost ? "Post title" : "Page title"} aria-label="Title" />
          <div className="plink">Address: <b>drinq.sg{isPost ? "/blog/" : "/"}</b><input name="slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="made-from-the-title" aria-label="Web address" /></div>
          <div className="panel pedbox">
            <div className="ptabs">
              <button type="button" className={tab === "write" ? "on" : ""} onClick={() => setTab("write")}>Write</button>
              <button type="button" className={tab === "preview" ? "on" : ""} onClick={() => setTab("preview")}>Preview</button>
            </div>
            {tab === "write" ? (
              <>
                <div className="ptools" role="toolbar" aria-label="Formatting">
                  <button type="button" onClick={() => line("## ")} title="Heading">H2</button>
                  <button type="button" onClick={() => line("### ")} title="Small heading">H3</button>
                  <button type="button" onClick={() => wrap("**", "**", "bold text")} title="Bold"><b>B</b></button>
                  <button type="button" onClick={() => wrap("_", "_", "italic text")} title="Italic"><i>I</i></button>
                  <button type="button" onClick={() => line("- ")} title="Bullet list">• List</button>
                  <button type="button" onClick={() => line("1. ")} title="Numbered list">1. List</button>
                  <button type="button" onClick={() => line("> ")} title="Quote">❝</button>
                  <button type="button" onClick={() => { const url = prompt("Link address (e.g. /whisky or https://…)"); if (url) wrap("[", `](${url})`, "link text"); }} title="Link">Link</button>
                  <label className="pbtn" title="Insert a picture">Picture<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], "content")} /></label>
                  {upMsg && <small>{upMsg}</small>}
                </div>
                <textarea ref={box} className="pmd" value={content} onChange={(e) => setContent(e.target.value)} rows={22}
                  placeholder={"Write here. Use the buttons above, or Markdown:\n\n## A heading\nSome **bold** text and a [link](/whisky).\n\n- a list item"} aria-label="Content" />
              </>
            ) : (
              <div className="md pprev" dangerouslySetInnerHTML={{ __html: (marked.parse(content || "_Nothing written yet._", { async: false }) as string).replace(/<script[\s\S]*?<\/script>/gi, "") }} />
            )}
          </div>
          {isPost && (
            <div className="panel"><h2>Excerpt</h2>
              <textarea name="excerpt" rows={3} defaultValue={v.excerpt} placeholder="One or two sentences shown on the blog page and when shared." className="pmd" style={{ minHeight: 0 }} />
            </div>
          )}
          <div className="panel seop" id="seo">
            <h2>SEO <span className={`sscore s-${good === checks.length ? "Good" : good >= checks.length - 2 ? "OK" : "Needswork"}`}>{good === checks.length ? "Good" : good >= checks.length - 2 ? "OK" : "Needs work"}</span></h2>
            <div className="serp"><small>drinq.sg{path.replace(/\//g, " › ").replace(/^ › /, " › ")}</small><b>{seoTitleFull || "Title"}</b><p>{desc || "Write some text or a meta description."}</p></div>
            <div className="field"><label>Focus keyword</label><input name="focusKeyword" value={seo.focusKeyword} onChange={(e) => setSeo({ ...seo, focusKeyword: e.target.value })} /></div>
            <div className="field"><label>SEO title · {seoTitleFull.length} characters</label><input name="seoTitle" value={seo.seoTitle} onChange={(e) => setSeo({ ...seo, seoTitle: e.target.value })} placeholder="Automatic: the title" /></div>
            <div className="field"><label>Meta description · {desc.length} characters</label><textarea name="seoDescription" rows={3} value={seo.seoDescription} onChange={(e) => setSeo({ ...seo, seoDescription: e.target.value })} placeholder="Automatic from the text" /></div>
            <label className="agree"><input type="checkbox" className="check" name="noindex" defaultChecked={init.noindex} /><span>Hide from Google</span></label>
            <ul className="schecks">{checks.map((c, i) => <li key={i} className={c.ok ? "ok" : "warn"}>{c.text}</li>)}</ul>
          </div>
        </div>
        <aside>
          <div className="panel pub">
            <h2>Publish</h2>
            <p>Status: <b>{v.status === "published" ? "Published" : "Draft"}</b></p>
            <input type="hidden" name="status" value={v.status} />
            <div className="pubbtns">
              <button className="btn btn-line btn-sm" name="intent" value="draft" disabled={busy}>Save draft</button>
              <button className="btn btn-sm" name="intent" value="publish" disabled={busy}>{v.status === "published" ? "Update" : "Publish"}</button>
            </div>
            {init.id && v.status === "published" && <a className="u" href={path} target="_blank" rel="noopener">View {isPost ? "post" : "page"} ↗</a>}
          </div>
          <div className="panel">
            <h2>{isPost ? "Cover picture" : "Picture"}</h2>
            {cover ? <img src={cover} alt="" className="pcov" /> : <p className="small">None yet.</p>}
            <div className="pubbtns">
              <label className="btn btn-line btn-sm">Upload<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], "cover")} /></label>
              {cover && <button type="button" className="btn btn-line btn-sm" onClick={() => setCover("")}>Remove</button>}
            </div>
            <p className="small">Or pick one from the <Link className="u" href="/admin/media" target="_blank">media library</Link> and paste its address:</p>
            <input value={cover} onChange={(e) => setCover(e.target.value)} placeholder="/img/…" className="pcovin" aria-label="Picture address" />
          </div>
        </aside>
      </div>
    </form>
  );
}
