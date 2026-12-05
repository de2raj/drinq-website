import type { Metadata } from "next";
import Link from "next/link";
import { everyProduct } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { productChecks } from "@/lib/seo";
import { getSections } from "@/lib/categories";
import { walkSubs } from "@/lib/catalogue";
import { getSetting } from "@/lib/settings";
import { addRedirect, deleteRedirect, runAutoFill, savePages, saveSite } from "./actions";

export const metadata: Metadata = { title: "SEO" };
export const dynamic = "force-dynamic";

// Delivery is an editable page now: its SEO is set in Admin → Pages → Delivery.
const INFO = [["/rewards", "DRINQ Rewards"], ["/faq", "FAQ"], ["/blog", "Blog"]];

export default async function Seo({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; filled?: string; expanded?: string }> }) {
  const sp = await searchParams;
  const [seo, products, redirects] = await Promise.all([getSetting("seo"), everyProduct(), db.redirect.findMany({ orderBy: { id: "desc" } })]);
  const shown = products.filter((p) => p.active);
  const rated = shown.map((p) => ({ p, ...productChecks(p, seo) }));
  const good = rated.filter((r) => r.label === "Good").length;
  const health = shown.length ? Math.round(rated.reduce((a, r) => a + r.score, 0) / shown.length) : 0;
  const count = (f: (r: (typeof rated)[number]) => boolean) => rated.filter(f).length;
  const worst = [...rated].sort((a, b) => a.score - b.score).slice(0, 12);
  const rows: [string, string][] = [
    ...(await getSections(true)).flatMap((s) => [[`/${s.slug}`, s.name] as [string, string], ...walkSubs(s).map((w) => [w.path, [s.name, ...w.trail.map((x) => x.name)].join(" › ")] as [string, string])]),
    ...(INFO as [string, string][]),
  ];
  const ok = (part: string) => sp.saved === part && <div className="notice">Saved.</div>;

  return (
    <div className="wrap admin">
      <nav className="snav"><a href="#overview">Overview</a><a href="#pages">Categories &amp; pages</a><a href="#redirects">Redirects</a><a href="#site">Site settings</a></nav>

      <section className="panel" id="overview">
        <h2>Overview</h2>
        {sp.filled && <div className="notice">Auto-fill done: SEO added to {sp.filled} products, and {sp.expanded} short descriptions extended.</div>}
        <form action={runAutoFill} className="autofill">
          <p><b>Auto-fill SEO.</b> Gives every product without them a focus keyword, an SEO title and a meta description, and adds a short paragraph written from the tasting notes to descriptions under 50 words (it also replaces the fact-list paragraph earlier versions added). Anything already written by hand is kept.</p>
          <button className="btn btn-sm">Auto-fill SEO</button>
        </form>
        <div className="tiles4">
          <div className="kpi"><span>SEO health</span><b>{health}%</b><small>{good} of {shown.length} products rated Good</small></div>
          <div className="kpi"><span>No focus keyword</span><b>{count((r) => !r.p.focusKeyword.trim())}</b><small>products</small></div>
          <div className="kpi"><span>Automatic description</span><b>{count((r) => !r.p.seoDescription.trim())}</b><small>products without their own</small></div>
          <div className="kpi"><span>Thin description</span><b>{count((r) => r.p.description.split(/\s+/).filter(Boolean).length < 50)}</b><small>under 50 words</small></div>
          <div className="kpi"><span>No photo</span><b>{count((r) => !r.p.image)}</b><small>products</small></div>
          <div className="kpi"><span>Hidden from Google</span><b>{count((r) => r.p.noindex)}</b><small>products</small></div>
        </div>
        <p className="small">Google finds every page through <a className="u" href="/sitemap.xml" target="_blank" rel="noopener">sitemap.xml</a> and <a className="u" href="/robots.txt" target="_blank" rel="noopener">robots.txt</a>. Product pages also tell Google the price, stock and brand.</p>
        <h3 className="sub-h">Products to improve first</h3>
        <div className="olist">
          {worst.map(({ p, score, label, checks }) => (
            <Link key={p.id} href={`/admin/products/${p.id}#seo`} className="orow">
              <span><b>{p.name}</b><small>{checks.find((c) => !c.ok)?.text ?? "All good"}</small></span>
              <span className={`sscore s-${label.replace(/\s/g, "")}`}>{label}</span>
              <b>{score}%</b>
            </Link>
          ))}
        </div>
      </section>

      <form action={savePages} className="panel" id="pages">
        <h2>Categories &amp; pages</h2>
        {ok("pages")}
        <p className="snote">Leave a box blank to use the automatic title or description. Titles get &ldquo;{seo.titleSuffix}&rdquo; added.</p>
        <div className="seorows">
          <div className="seorow head"><span>Page</span><span>SEO title</span><span>Meta description</span><span>Hide</span></div>
          {rows.map(([path, name]) => {
            const v = seo.pages[path];
            return (
              <div className="seorow" key={path}>
                <input type="hidden" name="path" value={path} />
                <span><b>{name}</b><small><a href={path} target="_blank" rel="noopener">{path}</a></small></span>
                <input name={`${path}.title`} defaultValue={v?.title ?? ""} placeholder="Automatic" aria-label={`${name} SEO title`} />
                <input name={`${path}.description`} defaultValue={v?.description ?? ""} placeholder="Automatic" aria-label={`${name} meta description`} />
                <label className="agree"><input type="checkbox" className="check" name={`${path}.noindex`} defaultChecked={v?.noindex} aria-label={`Hide ${name} from Google`} /></label>
              </div>
            );
          })}
        </div>
        <button className="btn">Save pages</button>
      </form>

      <section className="panel" id="redirects">
        <h2>Redirects</h2>
        {ok("redirects")}
        {sp.error === "redirects" && <div className="notice bad">Enter an old address that starts with / and a new address.</div>}
        <p className="snote">Send an old address to a new one (a permanent 301 redirect), so visitors and Google don&apos;t hit &ldquo;Not found&rdquo;. Old WooCommerce links like /product/chivas-regal-12-years already work on their own.</p>
        <form action={addRedirect} className="redform">
          <input name="from" placeholder="Old address, e.g. /product-category/whisky" aria-label="Old address" required />
          <span>→</span>
          <input name="to" placeholder="New address, e.g. /whisky" aria-label="New address" required />
          <button className="btn btn-sm">Add redirect</button>
        </form>
        {redirects.length > 0 ? (
          <div className="olist" style={{ marginTop: 12 }}>
            {redirects.map((r) => (
              <div key={r.id} className="orow redrow">
                <span><b>{r.from}</b><small>→ {r.to}</small></span>
                <small>{r.hits} {r.hits === 1 ? "visit" : "visits"}</small>
                <form action={deleteRedirect}><input type="hidden" name="id" value={r.id} /><button className="btn btn-sm btn-line">Delete</button></form>
              </div>
            ))}
          </div>
        ) : <p className="small">No redirects yet.</p>}
      </section>

      <form action={saveSite} className="panel" id="site">
        <h2>Site settings</h2>
        {ok("site")}
        <div className="fields">
          <div className="field full"><label htmlFor="homeTitle">Homepage title</label><input id="homeTitle" name="homeTitle" defaultValue={seo.homeTitle} /></div>
          <div className="field full"><label htmlFor="homeDescription">Homepage meta description</label><textarea id="homeDescription" name="homeDescription" rows={2} defaultValue={seo.homeDescription} /></div>
          <div className="field"><label htmlFor="titleSuffix">Added after every title</label><input id="titleSuffix" name="titleSuffix" defaultValue={seo.titleSuffix} placeholder="| DRINQ" /></div>
          <div className="field"><label htmlFor="shareImage">Share picture (address of an image)</label><input id="shareImage" name="shareImage" defaultValue={seo.shareImage} placeholder="https://… or /img/…" /></div>
          <div className="field full"><label htmlFor="googleVerification">Google Search Console verification</label><input id="googleVerification" name="googleVerification" defaultValue={seo.googleVerification} placeholder='Paste the meta tag Google gives you, e.g. <meta name="google-site-verification" content="…">' /></div>
        </div>
        <button className="btn">Save site settings</button>
      </form>
    </div>
  );
}
