"use client";
import { useActionState, useMemo, useState, type ChangeEvent, type DragEvent } from "react";
import { uploadMedia } from "@/app/admin/_content/actions";
import type { LayoutState } from "@/app/admin/products/categories/actions";
import { volumeOf } from "@/lib/sizes";
import { prepare, shrink } from "@/lib/photo";
import type { Banner } from "@/lib/types";

/** A category or sub-category in the editor. Sub-categories can hold their own, to any depth. */
type N = {
  name: string; slug: string; cats: string[]; subs: N[]; hidden?: boolean; from?: string[];
  blurb?: string; deal?: boolean; pic?: string; picProduct?: string; brands?: string[]; third?: "sizes" | "prices" | "none"; pinned?: string[]; sizes?: string[]; banner?: Banner;
};
type In = Omit<N, "subs" | "blurb"> & { blurb?: string; subs?: In[] };
type Path = number[];
type Prod = { slug: string; name: string; thumb: string; cats?: string[]; size?: string };
type Action = (s: LayoutState, fd: FormData) => Promise<LayoutState>;

/** True when the change came from picking a suggestion in the list, not from typing letters. */
const fromList = (e: ChangeEvent<HTMLInputElement>) => {
  const t = (e.nativeEvent as InputEvent).inputType;
  return !t || t === "insertReplacementText";
};

const move = <T,>(list: T[], i: number, by: number) => {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

/** Pick which product categories feed a category or sub-category. Typing a new name adds a new category. */
function CatPicker({ value, all, counts, onChange }: { value: string[]; all: string[]; counts: Record<string, number>; onChange: (v: string[]) => void }) {
  const [add, setAdd] = useState("");
  const left = all.filter((c) => !value.includes(c));
  const commit = (c: string) => { const t = c.trim(); if (t && !value.includes(t)) onChange([...value, t]); setAdd(""); };
  return (
    <div className="catpick">
      {value.map((c) => (
        <span key={c} className="catchip">{c} <small>{counts[c] ?? 0}</small>
          <button type="button" aria-label={`Remove ${c}`} onClick={() => onChange(value.filter((x) => x !== c))}>×</button>
        </span>
      ))}
      <input list="allcats" value={add} placeholder="+ Add product category" aria-label="Add a product category"
        onChange={(e) => { const v = e.target.value; if (fromList(e) && left.includes(v)) commit(v); else setAdd(v); }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(add); } }}
        onBlur={() => add.trim() && commit(add)} />
    </div>
  );
}

const uniq = <T,>(a: T[]) => [...new Set(a)];
const slugOf = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const treeCats = (n: N): string[] => [...n.cats, ...n.subs.flatMap(treeCats)];
const keyOf = (p: Path) => p.join(".");
/** Each category remembers the address it had when the page opened, so the server can forward it wherever it ends up. */
const stamp = (list: In[], base = ""): N[] => list.map((n) => {
  const here = `${base}/${n.slug}`;
  return { ...n, from: [here], subs: stamp(n.subs ?? [], here) };
});
const at = (list: N[], p: Path): N => p.slice(1).reduce((n, i) => n.subs[i], list[p[0]]);
const kidsOf = (list: N[], parent: Path) => (parent.length ? at(list, parent).subs : list);
const mapAt = (list: N[], p: Path, fn: (n: N) => N): N[] =>
  list.map((n, i) => (i !== p[0] ? n : p.length === 1 ? fn(n) : { ...n, subs: mapAt(n.subs, p.slice(1), fn) }));
const setKids = (list: N[], parent: Path, kids: N[]) => (parent.length ? mapAt(list, parent, (n) => ({ ...n, subs: kids })) : kids);
const startsWith = (a: Path, b: Path) => b.every((x, i) => a[i] === x);
/** An address not yet used next to these: "japanese", else "japanese-2"… */
const freeSlug = (sibs: N[], slug: string) => { let t = slug || "new", n = 2; while (sibs.some((x) => x.slug === t)) t = `${slug || "new"}-${n++}`; return t; };

/** Take the category at `from` and put it under `parent` before position `index` (default: last). */
function moveNode(list: N[], from: Path, parent: Path, index?: number): N[] | null {
  if (startsWith(parent, from)) return null; // not into itself or its own sub-categories
  const node = at(list, from);
  if (node.deal && parent.length) return null;
  const fromParent = from.slice(0, -1), fromIdx = from[from.length - 1];
  const afterOut = setKids(list, fromParent, kidsOf(list, fromParent).filter((_, i) => i !== fromIdx));
  // Taking it out shifts what came after it at that level.
  const p = [...parent];
  if (p.length >= from.length && startsWith(p, fromParent) && p[from.length - 1] > fromIdx) p[from.length - 1]--;
  let idx = index;
  if (idx !== undefined && keyOf(p) === keyOf(fromParent) && fromIdx < idx) idx--;
  const kids = [...kidsOf(afterOut, p)];
  const moved: N = { ...node, slug: freeSlug(kids, node.slug), ...(p.length === 0 ? { blurb: node.blurb ?? "" } : {}) };
  kids.splice(idx ?? kids.length, 0, moved);
  return setKids(afterOut, p, kids);
}
/** Every category and sub-category, in order, for the "Move into" list. */
const flat = (list: N[], base: Path = [], depth = 0): { n: N; p: Path; depth: number }[] =>
  list.flatMap((n, i) => [{ n, p: [...base, i], depth }, ...flat(n.subs, [...base, i], depth + 1)]);

export function CategoriesEditor({ initial, allCats, counts, prodCats, products, brandsOf, action }: { initial: In[]; allCats: string[]; counts: Record<string, number>; prodCats: string[][]; products: Prod[]; brandsOf: Record<string, [string, number][]>; action: Action }) {
  const [secs, setSecs] = useState<N[]>(() => stamp(initial));
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [state, formAction, pending] = useActionState(async (prev: LayoutState, fd: FormData) => {
    const r = await action(prev, fd);
    // Once saved, the current addresses are the ones to forward from next time.
    if (r.ok) { setSecs((l) => stamp(l)); setDirty(false); }
    return r;
  }, {});
  const [upMsg, setUpMsg] = useState("");
  const [drag, setDrag] = useState<Path | null>(null);
  const [over, setOver] = useState("");
  const byName = useMemo(() => new Map(products.map((p) => [p.name, p])), [products]);
  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const count = (cs: string[]) => (cs.length ? prodCats.filter((pc) => pc.some((c) => cs.includes(c))).length : 0);

  const change = (l: N[]) => { setSecs(l); setDirty(true); };
  const patch = (p: Path, v: Partial<N>) => change(mapAt(secs, p, (n) => ({ ...n, ...v })));
  const relocate = (from: Path, parent: Path, index?: number) => {
    const next = moveNode(secs, from, parent, index);
    if (next) { change(next); setOpen(null); }
  };
  const known = uniq([...allCats, ...flat(secs).flatMap(({ n }) => n.cats)]).sort();
  const placed = new Set(flat(secs).flatMap(({ n }) => n.cats));
  // Only categories whose products would be in no category at all. Extra tags on products that are placed (e.g. "Pale Lager"
  // on a beer) aren't a problem: they become the "Type" filter on that page.
  const loose = allCats.filter((c) => !placed.has(c) && counts[c] && products.some((p) => p.cats?.includes(c) && !p.cats.some((x) => placed.has(x))));

  const upload = async (p: Path, file?: File) => {
    if (!file) return;
    setUpMsg("Uploading…");
    const fd = new FormData();
    // Same clean-up as product photos: at most 1000px, plain background removed, saved as a small WebP. Drawings in SVG stay as they are.
    fd.set("file", file.type === "image/svg+xml" ? file : await prepare(file));
    const r = await uploadMedia(fd);
    setUpMsg(r.error ?? "");
    if (r.url) patch(p, { pic: r.url });
  };

  // Drag and drop: drop on a row = just above it; drop on "Put inside" = becomes its sub-category.
  const endDrag = () => { setDrag(null); setOver(""); };
  const target = (key: string, onDrop: () => void) => ({
    onDragOver: (e: DragEvent) => { if (drag) { e.preventDefault(); e.stopPropagation(); if (over !== key) setOver(key); } },
    onDrop: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); const d = drag; endDrag(); if (d) onDrop(); },
  });

  const row = (n: N, p: Path, depth: number, faded: boolean) => {
    const k = keyOf(p);
    const isOpen = open === k;
    const sibs = kidsOf(secs, p.slice(0, -1));
    const idx = p[p.length - 1];
    const canInto = drag && !startsWith(p, drag) && !n.deal && !at(secs, drag).deal;
    const prod = n.picProduct ? bySlug.get(n.picProduct) : undefined;
    const preview = n.pic || prod?.thumb || "";
    const top = p.length === 1;
    const parentPath = "/" + p.slice(0, -1).map((_, i) => at(secs, p.slice(0, i + 1)).slug).join("/");
    const targets = flat(secs).filter(({ n: t, p: tp }) => !t.deal && !startsWith(tp, p) && keyOf(tp) !== keyOf(p.slice(0, -1)));
    return (
      <div key={k}>
        <div className={`crow${top ? " ctopr" : " csubr"}${n.hidden || faded ? " off" : ""}${isOpen ? " open" : ""}${over === `r${k}` ? " over" : ""}`}
          style={{ paddingLeft: 16 + depth * 34 }} {...target(`r${k}`, () => drag && relocate(drag, p.slice(0, -1), idx))}>
          <span className="cgrip" draggable aria-label={`Drag ${n.name}`} title="Drag to move"
            onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", n.name); setDrag(p); setOpen(null); }}
            onDragEnd={endDrag}>⠿</span>
          <span className="cord">
            <button type="button" disabled={!idx} aria-label="Move up" onClick={() => relocate(p, p.slice(0, -1), idx - 1)}>↑</button>
            <button type="button" disabled={idx === sibs.length - 1} aria-label="Move down" onClick={() => relocate(p, p.slice(0, -1), idx + 2)}>↓</button>
          </span>
          <span className="cname">{depth > 0 && <i className="cdepth" aria-hidden>{"›".repeat(depth)}</i>}{n.name || "(no name)"}{n.deal && <i className="ctag">Deals</i>}{n.subs.length > 0 && <small className="csubn">{n.subs.length} sub</small>}</span>
          {canInto && (
            <span className={`cinto${over === `i${k}` ? " over" : ""}`} {...target(`i${k}`, () => drag && relocate(drag, p))}>Put inside ›</span>
          )}
          <span className="ccount">{count(treeCats(n))}{top ? " products" : ""}</span>
          <button type="button" className={`ceye${n.hidden ? " off" : ""}`} onClick={() => patch(p, { hidden: !n.hidden })} aria-label={n.hidden ? `Show ${n.name}` : `Hide ${n.name}`} title={n.hidden ? "Hidden from the shop. Click to show" : "Showing in the shop. Click to hide"}>
            {n.hidden ? "Hidden" : "Shown"}
          </button>
          <button type="button" className={`cmore${isOpen ? " on" : ""}`} aria-expanded={isOpen} aria-label={`Edit ${n.name || "category"}`} onClick={() => setOpen(isOpen ? null : k)}>{isOpen ? "Done" : "•••"}</button>
        </div>
        {isOpen && (
          <div className="cpanel" style={{ paddingLeft: 52 + depth * 34 }}>
            <div className="fields">
              <div className="field"><label>Name</label><input value={n.name} onChange={(e) => patch(p, { name: e.target.value, ...(n.from?.length ? {} : { slug: slugOf(e.target.value) }) })} /></div>
              <div className="field"><label>Web address</label><div className="catslug">{top ? "drinq.sg/" : `${parentPath}/`}<input value={n.slug} onChange={(e) => patch(p, { slug: e.target.value })} aria-label="Web address" /></div></div>
              {top && <div className="field full"><label>Short description (shown on its page)</label><input value={n.blurb ?? ""} onChange={(e) => patch(p, { blurb: e.target.value })} /></div>}
            </div>
            {!n.deal && (
              <div className="csublist">
                <b>Sub-categories ({n.subs.length})</b>
                {n.subs.length ? (
                  <div className="bestlist">
                    {n.subs.map((x, j) => (
                      <button key={j} type="button" className={`bestitem${x.hidden ? " off" : ""}`} onClick={() => setOpen(keyOf([...p, j]))} title={`Edit ${x.name}`}>
                        {x.name} <small>{count(treeCats(x))}</small>{x.subs.length > 0 && <small> · {x.subs.length} sub</small>}{x.hidden && <small> · hidden</small>}
                      </button>
                    ))}
                  </div>
                ) : <small>None yet.</small>}
                <div className="cacts">
                  <button type="button" className="btn btn-sm btn-line" onClick={() => { patch(p, { subs: [...n.subs, { name: "New sub-category", slug: freeSlug(n.subs, "new"), cats: [], subs: [] }] }); setOpen(keyOf([...p, n.subs.length])); }}>+ Add sub-category</button>
                </div>
              </div>
            )}
            {!n.deal && <MoveInto key={k} name={n.name} top={top} targets={targets} onMove={(to) => relocate(p, to)} />}
            {top && !n.deal && (
              <>
                <details className="cdet">
                  <summary>Picture</summary>
                  <div className="catpic row">
                    <div className="tilepv">{preview ? <img src={preview} alt="" /> : <small>First product in stock</small>}</div>
                    <div className="field"><label>A product&apos;s photo</label>
                      <input list="prodnames" defaultValue={prod?.name ?? ""} placeholder="Type a product name"
                        onChange={(e) => { const pr = byName.get(e.target.value); if (pr) patch(p, { picProduct: pr.slug, pic: "" }); else if (!e.target.value) patch(p, { picProduct: "" }); }} />
                    </div>
                    <div className="field"><label>or your own picture</label>
                      <input value={n.pic ?? ""} onChange={(e) => patch(p, { pic: e.target.value })} placeholder="Upload, or paste a link from Media" />
                      <label className="btn btn-sm upbtn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>Upload a picture<input type="file" accept="image/*" hidden onChange={(e) => upload(p, e.target.files?.[0])} /></label>
                      {upMsg ? <small>{upMsg}</small> : <small>Best: a square picture, about <b>800 × 800 px</b>, bottle centred on a plain background (it&apos;s removed automatically). JPG, PNG, WebP or SVG.</small>}
                    </div>
                  </div>
                </details>
                <MenuCols n={n} opts={brandsOf[n.from?.[0]?.slice(1) ?? n.slug] ?? []} idx={k} onChange={(v) => patch(p, v)} />
              </>
            )}
            <BannerEdit n={n} onChange={(banner) => patch(p, { banner })} />
            <Pinned n={n} idx={k} products={products} bySlug={bySlug} onChange={(pinned) => patch(p, { pinned })} />
            <SizePick n={n} products={products} onChange={(sizes) => patch(p, { sizes })} />
            <details className="cdet" open={!n.cats.length && !n.subs.length}>
              <summary>Which products go here <small>(advanced)</small></summary>
              <p className="small">Products ticked with any of these product categories show in {n.name || "this category"}. Moving categories keeps this as it is.</p>
              <CatPicker value={n.cats} all={known} counts={counts} onChange={(v) => patch(p, { cats: v })} />
              {n.subs.length > 0 && <p className="small" style={{ marginTop: 8 }}>Plus everything in its sub-categories: {uniq(n.subs.flatMap(treeCats)).map((c) => `${c} (${counts[c] ?? 0})`).join(", ")}.</p>}
            </details>
            {!n.deal && (
              <div className="cacts">
                <button type="button" className="btn btn-sm btn-line danger" onClick={() => {
                  if (!confirm(`Remove "${n.name}"${n.subs.length ? ` and its ${n.subs.length} sub-categories` : ""}? Its products stay in the shop.`)) return;
                  change(setKids(secs, p.slice(0, -1), sibs.filter((_, i) => i !== idx))); setOpen(null);
                }}>Remove</button>
              </div>
            )}
          </div>
        )}
        {n.subs.map((x, j) => row(x, [...p, j], depth + 1, faded || !!n.hidden))}
      </div>
    );
  };

  return (
    <form action={formAction}>
      <input type="hidden" name="sections" value={JSON.stringify(secs)} />
      <datalist id="allcats">{known.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="prodnames">{products.map((p) => <option key={p.slug} value={p.name} />)}</datalist>
      {loose.length > 0 && (
        <div className="notice">These product categories aren&apos;t in any category, so their products only show in search: {loose.map((c) => `${c} (${counts[c]})`).join(", ")}.</div>
      )}
      <div className="panel ctree">
        <div className="ctop">
          <b>Categories</b>
          <span>
            <button type="button" className="btn btn-sm btn-line" onClick={() => { change([...secs, { name: "New category", slug: freeSlug(secs, "new-category"), blurb: "", cats: [], subs: [] }]); setOpen(String(secs.length)); }}>+ Add category</button>
            <button className="btn btn-sm" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
          </span>
        </div>
        {drag && (
          <div className={`cdroptop${over === "top" ? " over" : ""}`} {...target("top", () => drag && relocate(drag, [], 0))}>
            {drag.length === 1 ? "Drop here to make it the first category" : "Drop here to make it a main category in the header"}
          </div>
        )}
        {secs.map((n, i) => row(n, [i], 0, false))}
        <div className="cfoot">
          <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save categories"}</button>
          {dirty && !pending && <span className="small">Unsaved changes</span>}
          {state.ok && !dirty && <span className="okmsg">{state.ok}</span>}
          {state.error && <span className="errmsg">{state.error}</span>}
        </div>
      </div>
    </form>
  );
}

/** "Move into…": put a category inside any other one, at any level, or make it a main category. */
function MoveInto({ name, top, targets, onMove }: { name: string; top: boolean; targets: { n: N; p: Path; depth: number }[]; onMove: (to: Path) => void }) {
  const [t, setT] = useState("");
  return (
    <div className="cmove box">
      <label>Move {name ? `“${name}”` : "it"} into
        <select className="sel" value={t} onChange={(e) => setT(e.target.value)} aria-label="Move into another category">
          <option value="">Choose…</option>
          {!top && <option value="top">Main categories (in the header)</option>}
          {targets.map(({ n, p, depth }) => <option key={keyOf(p)} value={keyOf(p)}>{"\u00a0\u00a0\u00a0".repeat(depth)}{depth ? "› " : ""}{n.name}</option>)}
        </select>
      </label>
      <button type="button" className="btn btn-sm" disabled={!t} onClick={() => onMove(t === "top" ? [] : t.split(".").map(Number))}>Move</button>
      <small>It moves with all its sub-categories. Old links forward to the new place after you save.</small>
    </div>
  );
}

/** "Shown first": products that lead this category's page, in this order. */
function Pinned({ n, idx, products, bySlug, onChange }: { n: N; idx: string; products: Prod[]; bySlug: Map<string, Prod>; onChange: (v: string[]) => void }) {
  const pins = n.pinned ?? [];
  const cs = treeCats(n);
  const here = products.filter((p) => !pins.includes(p.slug) && p.cats?.some((c) => cs.includes(c)));
  const byName = new Map(here.map((p) => [p.name, p]));
  const add = (name: string) => { const p = byName.get(name.trim()); if (p) onChange([...pins, p.slug]); };
  return (
    <details className="cdet" open={pins.length > 0}>
      <summary>Products shown first {pins.length > 0 && <small>({pins.length})</small>}</summary>
      <p className="small">These lead the page (when sorted by Best selling), in this order. Everything else follows as usual. Sold-out ones stay where you put them.</p>
      {pins.length > 0 && (
        <div className="bestlist">
          {pins.map((s, i) => {
            const p = bySlug.get(s);
            return (
              <span key={s} className="bestitem">
                <b className="pinno">{i + 1}</b>{p?.thumb && <img src={p.thumb} alt="" />}{p?.name ?? `${s} (no longer in the shop)`}
                <button type="button" aria-label="Move up" disabled={!i} onClick={() => onChange(move(pins, i, -1))}>↑</button>
                <button type="button" aria-label="Move down" disabled={i === pins.length - 1} onClick={() => onChange(move(pins, i, 1))}>↓</button>
                <button type="button" aria-label={`Remove ${p?.name ?? s}`} onClick={() => onChange(pins.filter((x) => x !== s))}>×</button>
              </span>
            );
          })}
        </div>
      )}
      <datalist id={`pins-${idx}`}>{here.map((p) => <option key={p.slug} value={p.name} />)}</datalist>
      <input className="brandadd" list={`pins-${idx}`} placeholder={`+ Add a product from ${n.name || "this category"} (type, then pick it)`} aria-label="Add a product to show first"
        onChange={(e) => { if (fromList(e) && byName.has(e.target.value)) { add(e.target.value); e.target.value = ""; } }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(e.currentTarget.value); e.currentTarget.value = ""; } }} />
    </details>
  );
}

/** The Size filter on this category's page: automatic (the 10 most common sizes) or the sizes picked here, in this order. */
function SizePick({ n, products, onChange }: { n: N; products: Prod[]; onChange: (v: string[]) => void }) {
  const picked = n.sizes ?? [];
  const cs = treeCats(n);
  const counts = new Map<string, number>();
  products.forEach((p) => { const z = p.size ? volumeOf(p.size) : ""; if (z && p.cats?.some((c) => cs.includes(c))) counts.set(z, (counts.get(z) ?? 0) + 1); });
  const rest = [...counts].filter(([z]) => !picked.includes(z)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return (
    <details className="cdet" open={picked.length > 0}>
      <summary>Volume filter {picked.length > 0 ? <small>({picked.length} picked)</small> : <small>(automatic)</small>}</summary>
      <p className="small">
        {picked.length ? "Only the ticked volumes show in the Volume filter on this page, in this order." : "Automatic: the 10 most common volumes show (330ml, 700ml… what one bottle or can holds, whatever the pack). Tick them to choose your own and set their order."}
        {" "}The filter shows only when at least two have products.
      </p>
      {counts.size === 0 && !picked.length && <p className="small">No products with a size here yet.</p>}
      <div className="sizelist">
        {picked.map((z, i) => (
          <label key={z} className="sizeitem on">
            <input type="checkbox" className="check" checked onChange={() => onChange(picked.filter((x) => x !== z))} />
            <b className="pinno">{i + 1}</b>{z} <small>{counts.get(z) ?? 0}</small>
            <button type="button" aria-label={`Move ${z} up`} disabled={!i} onClick={() => onChange(move(picked, i, -1))}>↑</button>
            <button type="button" aria-label={`Move ${z} down`} disabled={i === picked.length - 1} onClick={() => onChange(move(picked, i, 1))}>↓</button>
          </label>
        ))}
        {rest.map(([z, c]) => (
          <label key={z} className="sizeitem">
            <input type="checkbox" className="check" checked={false} onChange={() => onChange([...picked, z])} />{z} <small>{c}</small>
          </label>
        ))}
      </div>
      {picked.length > 0 && <button type="button" className="btn btn-sm btn-line" style={{ marginTop: 8 }} onClick={() => onChange([])}>Back to automatic</button>}
    </details>
  );
}

const UPICON = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>;

/** A banner picture on the category's page: one for computers, one for phones, and where a click goes. */
function BannerEdit({ n, onChange }: { n: N; onChange: (b: Banner | undefined) => void }) {
  const b = n.banner ?? { pic: "" };
  const [msg, setMsg] = useState("");
  const set = (v: Partial<Banner>) => { const next = { ...b, ...v }; onChange(next.pic || next.mobile ? next : undefined); };
  const up = async (key: "pic" | "mobile", file?: File) => {
    if (!file) return;
    setMsg("Uploading…");
    const fd = new FormData();
    fd.set("file", await shrink(file, key === "pic" ? 2400 : 1200));
    const r = await uploadMedia(fd);
    setMsg(r.error ?? "");
    if (r.url) set({ [key]: r.url });
  };
  const slot = (key: "pic" | "mobile", label: string, size: string) => (
    <div className={`bnslot ${key}`}>
      <b>{label}</b>
      <div className="bnpv">{b[key] ? <img src={b[key]} alt="" /> : <small>{key === "mobile" && b.pic ? "Uses the computer picture" : "No picture yet"}</small>}</div>
      <div className="bnact">
        <label className="btn btn-sm upbtn">{UPICON}{b[key] ? "Change" : "Upload"}<input type="file" accept="image/*" hidden onChange={(e) => up(key, e.target.files?.[0])} /></label>
        {b[key] && <button type="button" className="btn btn-sm btn-line" onClick={() => set({ [key]: "" })}>Remove</button>}
      </div>
      <small>Best: <b>{size}</b> px. JPG, PNG, WebP or GIF, under 6 MB.</small>
    </div>
  );
  return (
    <details className="cdet" open={!!n.banner}>
      <summary>Banner {n.banner && <small>(showing)</small>}</summary>
      <p className="small">Shows on {n.name || "this"}&apos;s page under the sub-category buttons, above the products. Design it in Canva or similar and upload it here. Leave empty for no banner.</p>
      <div className="bnedit">
        {slot("pic", "For computers", "2400 × 600")}
        {slot("mobile", "For phones (optional)", "1200 × 900")}
      </div>
      {msg && <p className="small">{msg}</p>}
      {(b.pic || b.mobile) && (
        <div className="fields">
          <div className="field"><label>When clicked, go to</label><input value={b.href ?? ""} placeholder="e.g. /deals or /spirits/gin (leave empty for no link)" onChange={(e) => set({ href: e.target.value.trim() })} /></div>
          <div className="field"><label>Words for screen readers and Google</label><input value={b.alt ?? ""} placeholder="e.g. Whisky week: 10% off single malts" maxLength={150} onChange={(e) => set({ alt: e.target.value })} /></div>
        </div>
      )}
    </details>
  );
}

/** The drop-down menu's columns for a main category. */
function MenuCols({ n, opts, idx, onChange }: { n: N; opts: [string, number][]; idx: string; onChange: (v: Partial<N>) => void }) {
  return (
    <details className="cdet menucols">
      <summary>Drop-down menu</summary>
      <div className="fields">
        <div className="field"><label>Top brands column</label>
          <select className="sel" aria-label="Top brands column" value={n.brands?.length ? "pick" : "auto"} onChange={(e) => onChange({ brands: e.target.value === "pick" ? opts.slice(0, 7).map(([b]) => b) : [] })}>
            <option value="auto">Automatic: the 7 brands with most products</option>
            <option value="pick">Pick the brands myself</option>
          </select>
        </div>
        <div className="field"><label>Next to the brands</label>
          <select className="sel" aria-label="Next to the brands" value={n.third === "prices" ? "prices" : "none"} onChange={(e) => onChange({ third: e.target.value as N["third"] })}>
            <option value="none">Nothing</option>
            <option value="prices">Shop by price</option>
          </select>
        </div>
      </div>
      {!!n.brands?.length && (
        <>
          <datalist id={`brands-${idx}`}>{opts.map(([b, c]) => <option key={b} value={b}>{`${c} products`}</option>)}</datalist>
          <div className="bestlist">
            {n.brands.map((b, k) => (
              <span key={b} className="bestitem">{b}
                <button type="button" aria-label="Move up" disabled={!k} onClick={() => onChange({ brands: move(n.brands!, k, -1) })}>↑</button>
                <button type="button" aria-label="Move down" disabled={k === n.brands!.length - 1} onClick={() => onChange({ brands: move(n.brands!, k, 1) })}>↓</button>
                <button type="button" aria-label={`Remove ${b}`} onClick={() => onChange({ brands: n.brands!.filter((x) => x !== b) })}>×</button>
              </span>
            ))}
          </div>
          {n.brands.length < 10 && (
            <input className="brandadd" list={`brands-${idx}`} placeholder="+ Add a brand (pick from the list or press Enter)" aria-label="Add a brand"
              onChange={(e) => { const v = e.target.value; if (fromList(e) && opts.some(([b]) => b === v)) { if (!n.brands!.includes(v)) onChange({ brands: [...n.brands!, v] }); e.target.value = ""; } }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const v = e.currentTarget.value.trim(); if (v && !n.brands!.includes(v)) onChange({ brands: [...n.brands!, v] }); e.currentTarget.value = ""; } }} />
          )}
          <small className="hint">Up to 10. Brands with no products in this category are left out of the menu.</small>
        </>
      )}
    </details>
  );
}

export function BestSellersEditor({ mode: mode0, slugs: slugs0, products, auto, action }: { mode: "auto" | "manual"; slugs: string[]; products: Prod[]; auto: Prod[]; action: Action }) {
  const [mode, setMode] = useState(mode0);
  const [slugs, setSlugs] = useState(slugs0);
  const [add, setAdd] = useState("");
  const [state, formAction, pending] = useActionState(action, {});
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const byName = new Map(products.map((p) => [p.name, p]));
  const pick = (name: string) => {
    const p = byName.get(name.trim());
    if (!p) return;
    if (!slugs.includes(p.slug)) setSlugs([...slugs, p.slug]);
    setAdd("");
  };
  return (
    <form action={formAction} className="panel">
      <h2>Best sellers on the homepage</h2>
      <input type="hidden" name="slugs" value={JSON.stringify(slugs)} />
      <div className="statopts">
        <label><input type="radio" name="mode" value="auto" checked={mode === "auto"} onChange={() => setMode("auto")} />
          <span><b>Automatic</b><small>The most sold products in paid orders over the last 30 days, topped up with popular picks while there are few orders. Sold-out products are skipped.</small></span></label>
        <label><input type="radio" name="mode" value="manual" checked={mode === "manual"} onChange={() => setMode("manual")} />
          <span><b>Pick them myself</b><small>Show the products below, in this order (up to 20). Sold-out ones are skipped.</small></span></label>
      </div>
      {mode === "auto" ? (
        <div className="bestlist"><small>Showing now:</small>{auto.map((p) => <span key={p.slug} className="bestitem">{p.thumb && <img src={p.thumb} alt="" />}{p.name}</span>)}</div>
      ) : (
        <>
          <div className="bestlist">
            {slugs.map((s, i) => {
              const p = bySlug.get(s);
              return (
                <span key={s} className="bestitem">
                  {p?.thumb && <img src={p.thumb} alt="" />}{p?.name ?? `${s} (not in the shop)`}
                  <button type="button" aria-label="Move up" disabled={!i} onClick={() => setSlugs(move(slugs, i, -1))}>↑</button>
                  <button type="button" aria-label="Move down" disabled={i === slugs.length - 1} onClick={() => setSlugs(move(slugs, i, 1))}>↓</button>
                  <button type="button" aria-label="Remove" onClick={() => setSlugs(slugs.filter((x) => x !== s))}>×</button>
                </span>
              );
            })}
          </div>
          {slugs.length < 20 && (
            <div className="field"><label>Add a product</label>
              <input list="prodnames" value={add} placeholder="Type a product name, then pick it or press Enter"
                onChange={(e) => { if (fromList(e) && byName.get(e.target.value)) pick(e.target.value); else setAdd(e.target.value); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); pick(add); } }} />
            </div>
          )}
        </>
      )}
      <div className="catfoot">
        <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save best sellers"}</button>
        {state.ok && <span className="okmsg">{state.ok}</span>}
        {state.error && <span className="errmsg">{state.error}</span>}
      </div>
    </form>
  );
}
