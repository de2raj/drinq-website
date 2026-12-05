"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { money } from "@/lib/money";
import type { Panel, PanelCat } from "@/lib/search-panel";
import type { ProductLite } from "@/lib/types";
import { AddButton } from "./AddButton";
import { IconSearch } from "./Icons";

type Item = { i: string; s: string; n: string; b: string; t: string; p: number; w: number; z: string; r: number; k: number; o: string };
type Data = { items: Item[]; panel: Panel };
type Cat = { name: string; href: string };
let DATA: Promise<Data> | null = null;
const load = () => (DATA ??= fetch("/api/search").then((r) => r.json()).catch(() => { DATA = null; return { items: [], panel: { popular: [], cats: [], brands: [], featured: [], allCats: [] } }; }));

const toLite = (x: Item): ProductLite => ({ id: x.i, slug: x.s, name: x.n, brand: x.b, size: x.z, price: x.p, was: x.w, thumb: x.t, inStock: !!x.k, rank: x.r });
const RECENT = "dq_recent";
const readRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) || "[]").slice(0, 5); } catch { return []; } };

/** "Glen" in bold wherever it appears in the name. */
function Bold({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "ig");
  return <>{text.split(re).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>;
}

function Chip({ c, onGo, hl }: { c: PanelCat; onGo: (href: string) => void; hl?: boolean }) {
  return (
    <Link href={c.href} className={`schip${hl ? " hl" : ""}`} onClick={(e) => { e.preventDefault(); onGo(c.href); }}>
      {c.flag ? <img className="flag" src={c.flag} alt="" /> : c.pic ? <img src={c.pic} alt="" /> : null}{c.label}
    </Link>
  );
}

/**
 * The header search. Clicking it opens a panel (recent and popular searches, categories, brands, featured products,
 * all picked in Admin → Search); typing turns it into instant results with "+ Add" on every product.
 */
export function SearchBox({ cats }: { cats: Cat[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState(false);
  const [hl, setHl] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const [top, setTop] = useState(0);
  const box = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const remember = (term: string) => {
    const t = term.trim();
    if (!t) return;
    const next = [t, ...readRecent().filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 5);
    try { localStorage.setItem(RECENT, JSON.stringify(next)); } catch {}
    setRecent(next);
  };
  const go = (href: string) => { setOpen(false); setQ(""); input.current?.blur(); router.push(href); };
  const searchFor = (term: string) => { remember(term); go(`/search?q=${encodeURIComponent(term.trim())}`); };

  const items = data?.items ?? [];
  const panel = data?.panel;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (s: string) => words.every((w) => s.toLowerCase().includes(w));
  const typing = q.trim().length >= 2;

  // Typing: products first (in stock, then names starting with what's typed, then best sellers), then categories and brands.
  const first = words[0] ?? "";
  const prods = typing
    ? items.filter((i) => match(`${i.n} ${i.b} ${i.o}`))
      .sort((a, b) => b.k - a.k || Number(b.n.toLowerCase().startsWith(first)) - Number(a.n.toLowerCase().startsWith(first)) || a.r - b.r)
    : [];
  const rows = prods.slice(0, 5);
  const catPool: PanelCat[] = panel?.allCats.length ? panel.allCats : cats.map((c) => ({ label: c.name, href: c.href, pic: "", flag: "" }));
  const catHits = typing ? catPool.filter((c) => match(c.label)).slice(0, 4) : [];
  const logos = new Map((panel?.brands ?? []).map((b) => [b.name.toLowerCase(), b.logo]));
  const brandHits = typing ? [...new Set(items.filter((i) => i.b && match(i.b)).map((i) => i.b))].slice(0, 3) : [];
  const links = typing
    ? [...rows.map((p) => `/p/${p.s}`), `search:${q.trim()}`, ...catHits.map((c) => c.href), ...brandHits.map((b) => `/search?q=${encodeURIComponent(b)}`)]
    : [];

  return (
    <form ref={box} className={`search${open ? " on" : ""}`} role="search" onSubmit={(e) => {
      e.preventDefault();
      const l = links[hl];
      if (hl >= 0 && l) return l.startsWith("search:") ? searchFor(l.slice(7)) : go(l);
      if (q.trim()) searchFor(q);
    }}>
      <IconSearch />
      <input
        ref={input} value={q} placeholder="Search 500+ drinks, brands…" aria-label="Search drinks" enterKeyHint="search" autoComplete="off"
        onFocus={() => { load().then(setData); setRecent(readRecent()); setTop(box.current?.getBoundingClientRect().bottom ?? 0); setOpen(true); }}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHl(-1); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHl((h) => Math.min(links.length - 1, h + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setHl((h) => Math.max(-1, h - 1)); }
          if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
        }}
      />
      {q && <button type="button" className="sclear" aria-label="Clear search" onClick={() => { setQ(""); setHl(-1); input.current?.focus(); }}>✕</button>}

      {open && (
        <div className="spanel" role="dialog" aria-label="Search" style={{ "--stop": `${top + 8}px` } as CSSProperties}>
          <div className="sleft">
            {!typing ? (
              <>
                {recent.length > 0 && (
                  <section>
                    <h6>Your recent searches <button type="button" onClick={() => { try { localStorage.removeItem(RECENT); } catch {} setRecent([]); }}>Clear</button></h6>
                    {recent.map((t) => <button type="button" key={t} className="sq" onClick={() => searchFor(t)}><i aria-hidden="true">↺</i>{t}<em aria-hidden="true">›</em></button>)}
                  </section>
                )}
                {!!panel?.popular.length && (
                  <section>
                    <h6>Popular searches</h6>
                    {panel.popular.map((t) => <button type="button" key={t} className="sq" onClick={() => searchFor(t)}><i aria-hidden="true"><IconSearch /></i>{t}<em aria-hidden="true">›</em></button>)}
                  </section>
                )}
                {!!panel?.cats.length && (
                  <section><h6>Popular categories</h6><div className="schips">{panel.cats.map((c) => <Chip key={c.href} c={c} onGo={go} />)}</div></section>
                )}
                {!!panel?.brands.length && (
                  <section>
                    <h6>Popular brands</h6>
                    <div className="sbrands">{panel.brands.map((b) => (
                      <Link key={b.name} href={b.href} onClick={(e) => { e.preventDefault(); remember(b.name); go(b.href); }} aria-label={b.name}>
                        {b.logo ? <img src={b.logo} alt="" /> : b.name}
                      </Link>
                    ))}</div>
                  </section>
                )}
                {!panel && <p className="small">Loading…</p>}
              </>
            ) : (
              <>
                <section className="srows">
                  {rows.map((p, i) => (
                    <div key={p.s} className={`srow${hl === i ? " hl" : ""}${p.k ? "" : " oos"}`}>
                      <Link href={`/p/${p.s}`} onClick={(e) => { e.preventDefault(); go(`/p/${p.s}`); }}>
                        {p.t ? <img src={p.t} alt="" /> : <span className="noimg" />}
                        <span className="rn"><Bold text={p.n} words={words} /></span>
                        <b className="rp">{money(p.p)}{p.w > p.p && <s>{money(p.w)}</s>}</b>
                      </Link>
                      <AddButton p={toLite(p)} />
                    </div>
                  ))}
                  {!rows.length && <p className="sempty">Nothing matches “{q.trim()}”. Try a brand, or a type like “gin”.</p>}
                  <button type="button" className={`sall${hl === rows.length ? " hl" : ""}`} onClick={() => searchFor(q)}>
                    {prods.length ? `See all ${prods.length} results for “${q.trim()}”` : `Search for “${q.trim()}”`} <span aria-hidden="true">→</span>
                  </button>
                </section>
                {catHits.length > 0 && (
                  <section><h6>Categories</h6><div className="schips">{catHits.map((c, i) => <Chip key={c.href} c={c} onGo={go} hl={hl === rows.length + 1 + i} />)}</div></section>
                )}
                {brandHits.length > 0 && (
                  <section>
                    <h6>Brands</h6>
                    <div className="sbrands">{brandHits.map((b, i) => {
                      const href = `/search?q=${encodeURIComponent(b)}`, logo = logos.get(b.toLowerCase());
                      return (
                        <Link key={b} href={href} className={hl === rows.length + 1 + catHits.length + i ? "hl" : ""} onClick={(e) => { e.preventDefault(); remember(b); go(href); }} aria-label={b}>
                          {logo ? <img src={logo} alt="" /> : b}
                        </Link>
                      );
                    })}</div>
                  </section>
                )}
              </>
            )}
          </div>
          <div className="sright">
            <h6>{typing ? <>Products <small>{prods.length} found</small></> : <>Featured <Link href="/deals" onClick={(e) => { e.preventDefault(); go("/deals"); }}>See all deals</Link></>}</h6>
            <div className="sgrid">
              {(typing ? prods.slice(0, 9).map(toLite) : panel?.featured ?? []).map((p) => (
                <div key={p.slug} className={`scard${p.inStock ? "" : " oos"}`}>
                  {p.was > p.price && <span className="ssale">Sale</span>}
                  <Link href={`/p/${p.slug}`} onClick={(e) => { e.preventDefault(); go(`/p/${p.slug}`); }}>
                    {p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <span className="noimg" />}
                    <span className="pn">{typing ? <Bold text={p.name} words={words} /> : p.name}</span>
                  </Link>
                  {p.size && <span className="size">{p.size}</span>}
                  <div className="sprow"><b>{money(p.price)}</b>{p.was > p.price && <s>{money(p.was)}</s>}<AddButton p={p} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
