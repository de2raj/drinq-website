"use client";
import { useActionState, useMemo, useState, type ChangeEvent } from "react";
import { uploadMedia } from "@/app/admin/_content/actions";
import type { LayoutState } from "@/app/admin/products/categories/actions";

type Sub = { name: string; slug: string; cats: string[]; was?: string };
type Sec = { name: string; slug: string; blurb: string; cats: string[]; subs: Sub[]; deal?: boolean; hidden?: boolean; pic?: string; picProduct?: string; brands?: string[]; third?: "sizes" | "prices" | "none"; was?: string };
type Prod = { slug: string; name: string; thumb: string };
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

export function CategoriesEditor({ initial, allCats, counts, products, brandsOf, action }: { initial: Sec[]; allCats: string[]; counts: Record<string, number>; products: Prod[]; brandsOf: Record<string, [string, number][]>; action: Action }) {
  const [secs, setSecs] = useState<Sec[]>(() => initial.map((s) => ({ ...s, was: s.slug, subs: s.subs.map((x) => ({ ...x, was: x.slug })) })));
  const [state, formAction, pending] = useActionState(async (prev: LayoutState, fd: FormData) => {
    const r = await action(prev, fd);
    // Once saved, the current addresses are the ones to forward from next time.
    if (r.ok) setSecs((l) => l.map((s) => ({ ...s, was: s.slug, subs: s.subs.map((x) => ({ ...x, was: x.slug })) })));
    return r;
  }, {});
  const [upMsg, setUpMsg] = useState<Record<number, string>>({});
  const byName = useMemo(() => new Map(products.map((p) => [p.name, p])), [products]);
  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const set = (i: number, patch: Partial<Sec>) => setSecs((l) => l.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const setSub = (i: number, j: number, patch: Partial<Sub>) => set(i, { subs: secs[i].subs.map((x, k) => (k === j ? { ...x, ...patch } : x)) });
  const known = [...new Set([...allCats, ...secs.flatMap((s) => [...s.cats, ...s.subs.flatMap((x) => x.cats)])])].sort();
  const placed = new Set(secs.flatMap((s) => [...s.cats, ...s.subs.flatMap((x) => x.cats)]));
  const loose = allCats.filter((c) => !placed.has(c) && counts[c]);

  const upload = async (i: number, file?: File) => {
    if (!file) return;
    setUpMsg((m) => ({ ...m, [i]: "Uploading…" }));
    const fd = new FormData();
    fd.set("file", file);
    const r = await uploadMedia(fd);
    setUpMsg((m) => ({ ...m, [i]: r.error ?? "" }));
    if (r.url) set(i, { pic: r.url });
  };

  return (
    <form action={formAction}>
      <input type="hidden" name="sections" value={JSON.stringify(secs)} />
      <datalist id="allcats">{known.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="prodnames">{products.map((p) => <option key={p.slug} value={p.name} />)}</datalist>
      {loose.length > 0 && (
        <div className="notice">These product categories aren&apos;t in any category, so their products only show in search: {loose.map((c) => `${c} (${counts[c]})`).join(", ")}.</div>
      )}
      {secs.map((s, i) => {
        const prod = s.picProduct ? bySlug.get(s.picProduct) : undefined;
        const preview = s.pic || prod?.thumb || "";
        return (
          <section key={i} className={`panel catcard${s.hidden ? " off" : ""}`}>
            <div className="cathead">
              <span className="catord">
                <button type="button" className="btn btn-sm btn-line" disabled={!i} aria-label="Move up" onClick={() => setSecs(move(secs, i, -1))}>↑</button>
                <button type="button" className="btn btn-sm btn-line" disabled={i === secs.length - 1} aria-label="Move down" onClick={() => setSecs(move(secs, i, 1))}>↓</button>
              </span>
              <input className="catname" value={s.name} onChange={(e) => set(i, { name: e.target.value })} aria-label="Category name" placeholder="Category name" />
              {s.deal && <i className="ctag">Deals</i>}
              <label className="agree"><input type="checkbox" className="check" checked={!s.hidden} onChange={(e) => set(i, { hidden: !e.target.checked })} /><span>Show in shop</span></label>
              {!s.deal && <button type="button" className="btn btn-sm btn-line" onClick={() => confirm(`Remove "${s.name}"? Its products stay in the shop.`) && setSecs(secs.filter((_, k) => k !== i))}>Remove</button>}
            </div>
            <div className="catbody">
              <div className="fields">
                <div className="field"><label>Web address</label><div className="catslug">drinq.sg/<input value={s.slug} onChange={(e) => set(i, { slug: e.target.value })} aria-label="Web address" /></div></div>
                <div className="field full"><label>Short description (shown on its page)</label><input value={s.blurb} onChange={(e) => set(i, { blurb: e.target.value })} /></div>
                <div className="field full"><label>Products from these product categories</label>
                  <CatPicker value={s.cats} all={known} counts={counts} onChange={(v) => set(i, { cats: v })} />
                </div>
              </div>
              {!s.deal && (
                <div className="catpic">
                  <div className="tilepv">{preview ? <img src={preview} alt="" /> : <small>First product in stock</small>}</div>
                  <div className="field"><label>Picture: a product&apos;s photo</label>
                    <input list="prodnames" defaultValue={prod?.name ?? ""} placeholder="Type a product name"
                      onChange={(e) => { const p = byName.get(e.target.value); if (p) set(i, { picProduct: p.slug, pic: "" }); else if (!e.target.value) set(i, { picProduct: "" }); }} />
                  </div>
                  <div className="field"><label>or your own picture</label>
                    <input value={s.pic ?? ""} onChange={(e) => set(i, { pic: e.target.value })} placeholder="Upload, or paste a link from Media" />
                    <label className="btn btn-sm btn-line upbtn">Upload<input type="file" accept="image/*" hidden onChange={(e) => upload(i, e.target.files?.[0])} /></label>
                    {upMsg[i] && <small>{upMsg[i]}</small>}
                  </div>
                </div>
              )}
            </div>
            {!s.deal && (
              <div className="csubs menucols">
                <h3>Drop-down menu</h3>
                <div className="fields">
                  <div className="field"><label>Top brands column</label>
                    <select className="sel" aria-label="Top brands column" value={s.brands?.length ? "pick" : "auto"} onChange={(e) => set(i, { brands: e.target.value === "pick" ? (brandsOf[s.was ?? s.slug] ?? []).slice(0, 7).map(([b]) => b) : [] })}>
                      <option value="auto">Automatic: the 7 brands with most products</option>
                      <option value="pick">Pick the brands myself</option>
                    </select>
                  </div>
                  <div className="field"><label>Third column</label>
                    <select className="sel" aria-label="Third column" value={s.third ?? "sizes"} onChange={(e) => set(i, { third: e.target.value as Sec["third"] })}>
                      <option value="sizes">Popular sizes</option>
                      <option value="prices">Shop by price</option>
                      <option value="none">Don&apos;t show</option>
                    </select>
                  </div>
                </div>
                {!!s.brands?.length && (
                  <>
                    <datalist id={`brands-${i}`}>{(brandsOf[s.was ?? s.slug] ?? []).map(([b, n]) => <option key={b} value={b}>{`${n} products`}</option>)}</datalist>
                    <div className="bestlist">
                      {s.brands.map((b, k) => (
                        <span key={b} className="bestitem">{b}
                          <button type="button" aria-label="Move up" disabled={!k} onClick={() => set(i, { brands: move(s.brands!, k, -1) })}>↑</button>
                          <button type="button" aria-label="Move down" disabled={k === s.brands!.length - 1} onClick={() => set(i, { brands: move(s.brands!, k, 1) })}>↓</button>
                          <button type="button" aria-label={`Remove ${b}`} onClick={() => set(i, { brands: s.brands!.filter((x) => x !== b) })}>×</button>
                        </span>
                      ))}
                    </div>
                    {s.brands.length < 10 && (
                      <input className="brandadd" list={`brands-${i}`} placeholder="+ Add a brand (pick from the list or press Enter)" aria-label="Add a brand"
                        onChange={(e) => { const v = e.target.value; if (fromList(e) && (brandsOf[s.was ?? s.slug] ?? []).some(([b]) => b === v)) { if (!s.brands!.includes(v)) set(i, { brands: [...s.brands!, v] }); e.target.value = ""; } }}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const v = e.currentTarget.value.trim(); if (v && !s.brands!.includes(v)) set(i, { brands: [...s.brands!, v] }); e.currentTarget.value = ""; } }} />
                    )}
                    <small className="hint">Up to 10. Brands with no products in this category are left out of the menu.</small>
                  </>
                )}
              </div>
            )}
            {!s.deal && (
              <div className="csubs">
                <h3>Sub-categories</h3>
                {s.subs.map((x, j) => (
                  <div key={j} className="subrow">
                    <span className="catord">
                      <button type="button" className="btn btn-sm btn-line" disabled={!j} aria-label="Move up" onClick={() => set(i, { subs: move(s.subs, j, -1) })}>↑</button>
                      <button type="button" className="btn btn-sm btn-line" disabled={j === s.subs.length - 1} aria-label="Move down" onClick={() => set(i, { subs: move(s.subs, j, 1) })}>↓</button>
                    </span>
                    <input value={x.name} onChange={(e) => setSub(i, j, { name: e.target.value })} aria-label="Sub-category name" placeholder="Name" />
                    <span className="catslug">/{s.slug}/<input value={x.slug} onChange={(e) => setSub(i, j, { slug: e.target.value })} aria-label="Sub-category address" /></span>
                    <CatPicker value={x.cats} all={known} counts={counts} onChange={(v) => setSub(i, j, { cats: v })} />
                    <button type="button" className="btn btn-sm btn-line" onClick={() => set(i, { subs: s.subs.filter((_, k) => k !== j) })}>Remove</button>
                  </div>
                ))}
                <button type="button" className="btn btn-sm btn-line" onClick={() => set(i, { subs: [...s.subs, { name: "", slug: "", cats: [] }] })}>+ Add sub-category</button>
              </div>
            )}
          </section>
        );
      })}
      <div className="catfoot">
        <button type="button" className="btn btn-line" onClick={() => setSecs([...secs, { name: "", slug: "", blurb: "", cats: [], subs: [] }])}>+ Add category</button>
        <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save categories"}</button>
        {state.ok && <span className="okmsg">{state.ok}</span>}
        {state.error && <span className="errmsg">{state.error}</span>}
      </div>
    </form>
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
