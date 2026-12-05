"use client";
import { useActionState, useMemo, useState, type ChangeEvent, type DragEvent } from "react";
import { uploadMedia } from "@/app/admin/_content/actions";
import type { LayoutState } from "@/app/admin/products/categories/actions";

type Sub = { name: string; slug: string; cats: string[]; hidden?: boolean; from?: string[] };
type Sec = { name: string; slug: string; blurb: string; cats: string[]; subs: Sub[]; deal?: boolean; hidden?: boolean; pic?: string; picProduct?: string; brands?: string[]; third?: "sizes" | "prices" | "none"; from?: string[] };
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

const uniq = <T,>(a: T[]) => [...new Set(a)];
const slugOf = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
/** Each category remembers the addresses it had when the page opened, so the server can forward them wherever it ends up. */
const stamp = (l: Sec[]): Sec[] => l.map((s) => ({ ...s, from: [`/${s.slug}`], subs: s.subs.map((x) => ({ ...x, from: [`/${s.slug}/${x.slug}`] })) }));
/** A sub-category address not yet used in this category: "japanese", else "japanese-2"… */
const freeSlug = (subs: Sub[], slug: string) => { let t = slug, n = 2; while (subs.some((x) => x.slug === t)) t = `${slug}-${n++}`; return t; };
/** Product categories a category keeps after losing a sub-category: drop the ones only that sub used. */
const without = (sec: Sec, gone: Sub) => sec.cats.filter((c) => !gone.cats.includes(c) || sec.subs.some((x) => x !== gone && x.cats.includes(c)));

type Open = { i: number; j?: number } | null;
/** Take item `from` out and put it before what was at `to` (undefined = last). */
const s0 = <T,>(list: T[], from: number, to?: number) => {
  const next = [...list];
  const [it] = next.splice(from, 1);
  let at = to ?? next.length + 1;
  if (to !== undefined && from < to) at -= 1;
  next.splice(Math.min(at, next.length), 0, it);
  return next;
};

export function CategoriesEditor({ initial, allCats, counts, prodCats, products, brandsOf, action }: { initial: Sec[]; allCats: string[]; counts: Record<string, number>; prodCats: string[][]; products: Prod[]; brandsOf: Record<string, [string, number][]>; action: Action }) {
  const [secs, setSecs] = useState<Sec[]>(() => stamp(initial));
  const [open, setOpen] = useState<Open>(null);
  const [dirty, setDirty] = useState(false);
  const [state, formAction, pending] = useActionState(async (prev: LayoutState, fd: FormData) => {
    const r = await action(prev, fd);
    // Once saved, the current addresses are the ones to forward from next time.
    if (r.ok) { setSecs((l) => stamp(l)); setDirty(false); }
    return r;
  }, {});
  const [upMsg, setUpMsg] = useState("");
  const byName = useMemo(() => new Map(products.map((p) => [p.name, p])), [products]);
  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const count = (cs: string[]) => (cs.length ? prodCats.filter((pc) => pc.some((c) => cs.includes(c))).length : 0);

  const change = (l: Sec[]) => { setSecs(l); setDirty(true); };
  const set = (i: number, patch: Partial<Sec>) => change(secs.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const setSub = (i: number, j: number, patch: Partial<Sub>) => set(i, { subs: secs[i].subs.map((x, k) => (k === j ? { ...x, ...patch } : x)) });
  const known = [...new Set([...allCats, ...secs.flatMap((s) => [...s.cats, ...s.subs.flatMap((x) => x.cats)])])].sort();
  const placed = new Set(secs.flatMap((s) => [...s.cats, ...s.subs.flatMap((x) => x.cats)]));
  const loose = allCats.filter((c) => !placed.has(c) && counts[c]);
  const targets = (but: number) => secs.map((s, k) => ({ s, k })).filter(({ s, k }) => k !== but && !s.deal);

  /** Category i goes inside category t: as one sub-category, or with its sub-categories. */
  const moveInto = (i: number, t: number, keep: boolean) => {
    const src = secs[i], dst = secs[t];
    const allCs = uniq([...src.cats, ...src.subs.flatMap((x) => x.cats)]);
    let subs = [...dst.subs], from = dst.from ?? [];
    if (keep) {
      for (const x of src.subs) subs.push({ ...x, slug: freeSlug(subs, x.slug) });
      from = [...from, ...(src.from ?? [])];
    } else {
      subs.push({ name: src.name, slug: freeSlug(subs, src.slug), cats: allCs, from: [...(src.from ?? []), ...src.subs.flatMap((x) => x.from ?? [])] });
    }
    const next = secs.map((s, k) => (k === t ? { ...dst, subs, from, cats: uniq([...dst.cats, ...allCs]) } : s)).filter((_, k) => k !== i);
    change(next);
    setOpen(null);
  };
  /** Sub-category (i, j) goes to category t, before its sub-category `at` (or last). */
  const moveSub = (i: number, j: number, t: number, at?: number) => {
    const x = secs[i].subs[j];
    if (t === i) {
      const subs = s0(secs[i].subs, j, at);
      change(secs.map((s, k) => (k === i ? { ...s, subs } : s)));
    } else {
      change(secs.map((s, k) => {
        if (k === i) return { ...s, cats: without(s, x), subs: s.subs.filter((_, m) => m !== j) };
        if (k !== t) return s;
        const subs = [...s.subs];
        subs.splice(at ?? subs.length, 0, { ...x, slug: freeSlug(s.subs, x.slug) });
        return { ...s, cats: uniq([...s.cats, ...x.cats]), subs };
      }));
    }
    setOpen(null);
  };
  /** Sub-category (i, j) becomes a top category, placed before category `at` (default: just after its old one). */
  const toTop = (i: number, j: number, at = i + 1) => {
    const x = secs[i].subs[j];
    let slug = x.slug, n = 2;
    while (secs.some((s) => s.slug === slug)) slug = `${x.slug}-${n++}`;
    const next = secs.map((s, k) => (k === i ? { ...s, cats: without(s, x), subs: s.subs.filter((_, m) => m !== j) } : s));
    next.splice(at, 0, { name: x.name, slug, blurb: "", cats: x.cats, subs: [], from: x.from });
    change(next);
    setOpen(null);
  };

  // Drag and drop: grab a row's handle, drop it on another row (it goes just above that row).
  const [drag, setDrag] = useState<{ i: number; j?: number } | null>(null);
  const [over, setOver] = useState<string>("");
  const drop = (to: { i: number; j?: number } | "top") => {
    const d = drag;
    setDrag(null); setOver("");
    if (!d) return;
    if (to === "top") {
      // The strip above the list: a category goes first; a sub-category becomes the first top category.
      if (d.j === undefined) change(s0(secs, d.i, 0)); else toTop(d.i, d.j, 0);
      setOpen(null);
      return;
    }
    if (d.j === undefined) {
      if (to.j === undefined) { if (to.i !== d.i) { change(s0(secs, d.i, to.i)); setOpen(null); } return; }
      // A whole category dropped among another one's sub-categories: put it inside, as one sub-category.
      if (to.i !== d.i && !secs[to.i].deal && !secs[d.i].deal && confirm(`Put "${secs[d.i].name}" inside "${secs[to.i].name}" as a sub-category?`)) moveInto(d.i, to.i, false);
      return;
    }
    if (secs[to.i].deal) return;
    if (to.j === undefined) {
      // A sub-category dropped on a category row: it moves to that category (first in its list).
      moveSub(d.i, d.j, to.i, 0);
    } else if (!(to.i === d.i && to.j === d.j)) moveSub(d.i, d.j, to.i, to.j);
  };
  const dnd = (key: string, me: { i: number; j?: number }) => ({
    onDragOver: (e: DragEvent) => { if (drag) { e.preventDefault(); if (over !== key) setOver(key); } },
    onDragLeave: () => over === key && setOver(""),
    onDrop: (e: DragEvent) => { e.preventDefault(); drop(me); },
  });
  const handle = (me: { i: number; j?: number }, name: string) => (
    <span className="cgrip" draggable aria-label={`Drag ${name}`} title="Drag to move"
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", name); setDrag(me); }}
      onDragEnd={() => { setDrag(null); setOver(""); }}>⠿</span>
  );

  const upload = async (i: number, file?: File) => {
    if (!file) return;
    setUpMsg("Uploading…");
    const fd = new FormData();
    fd.set("file", file);
    const r = await uploadMedia(fd);
    setUpMsg(r.error ?? "");
    if (r.url) set(i, { pic: r.url });
  };

  const eye = (hidden: boolean | undefined, flip: () => void, name: string) => (
    <button type="button" className={`ceye${hidden ? " off" : ""}`} onClick={flip} aria-label={hidden ? `Show ${name}` : `Hide ${name}`} title={hidden ? "Hidden from the shop. Click to show" : "Showing in the shop. Click to hide"}>
      {hidden ? "Hidden" : "Shown"}
    </button>
  );
  const arrows = (k: number, len: number, mv: (by: number) => void) => (
    <span className="cord">
      <button type="button" disabled={!k} aria-label="Move up" onClick={() => mv(-1)}>↑</button>
      <button type="button" disabled={k === len - 1} aria-label="Move down" onClick={() => mv(1)}>↓</button>
    </span>
  );
  const more = (o: { i: number; j?: number }, name: string) => {
    const on = open?.i === o.i && open?.j === o.j;
    return <button type="button" className={`cmore${on ? " on" : ""}`} aria-expanded={on} aria-label={`Edit ${name || "category"}`} onClick={() => setOpen(on ? null : o)}>{on ? "Done" : "•••"}</button>;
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
            <button type="button" className="btn btn-sm btn-line" onClick={() => { change([...secs, { name: "New category", slug: "", blurb: "", cats: [], subs: [] }]); setOpen({ i: secs.length }); }}>+ Add category</button>
            <button className="btn btn-sm" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
          </span>
        </div>
        {drag && (
          <div className={`cdroptop${over === "top" ? " over" : ""}`} onDragOver={(e) => { e.preventDefault(); if (over !== "top") setOver("top"); }} onDrop={(e) => { e.preventDefault(); drop("top"); }}>
            {drag.j === undefined ? "Drop here to make it the first category" : "Drop here to make it a main category in the header"}
          </div>
        )}
        {secs.map((s, i) => {
          const isOpen = open?.i === i && open.j === undefined;
          const prod = s.picProduct ? bySlug.get(s.picProduct) : undefined;
          const preview = s.pic || prod?.thumb || "";
          return (
            <div key={i} className="cgroup">
              <div className={`crow ctopr${s.hidden ? " off" : ""}${isOpen ? " open" : ""}${over === `t${i}` ? " over" : ""}`} {...dnd(`t${i}`, { i })}>
                {handle({ i }, s.name)}
                {arrows(i, secs.length, (by) => { change(move(secs, i, by)); setOpen(null); })}
                <span className="cname">{s.name || "(no name)"}{s.deal && <i className="ctag">Deals</i>}</span>
                <span className="ccount">{count([...s.cats, ...s.subs.flatMap((x) => x.cats)])} products</span>
                {eye(s.hidden, () => set(i, { hidden: !s.hidden }), s.name)}
                {more({ i }, s.name)}
              </div>
              {isOpen && (
                <div className="cpanel">
                  <div className="fields">
                    <div className="field"><label>Name</label><input value={s.name} onChange={(e) => set(i, { name: e.target.value, ...(s.from?.length ? {} : { slug: slugOf(e.target.value) }) })} /></div>
                    <div className="field"><label>Web address</label><div className="catslug">drinq.sg/<input value={s.slug} onChange={(e) => set(i, { slug: e.target.value })} aria-label="Web address" /></div></div>
                    <div className="field full"><label>Short description (shown on its page)</label><input value={s.blurb} onChange={(e) => set(i, { blurb: e.target.value })} /></div>
                  </div>
                  {!s.deal && (
                    <div className="csublist">
                      <b>Sub-categories ({s.subs.length})</b>
                      {s.subs.length ? (
                        <div className="bestlist">
                          {s.subs.map((x, j) => (
                            <button key={j} type="button" className={`bestitem${x.hidden ? " off" : ""}`} onClick={() => setOpen({ i, j })} title={`Edit ${x.name}`}>
                              {x.name} <small>{count(x.cats)}</small>{x.hidden && <small> · hidden</small>}
                            </button>
                          ))}
                        </div>
                      ) : <small>None yet.</small>}
                      <small>Click one to edit it. They&apos;re also listed under {s.name || "this category"} below.</small>
                    </div>
                  )}
                  {!s.deal && (
                    <>
                      <MoveInto targets={targets(i)} hasSubs={s.subs.length > 0} name={s.name} onMove={(t, keep) => moveInto(i, t, keep)} />
                      <details className="cdet">
                        <summary>Picture</summary>
                        <div className="catpic row">
                          <div className="tilepv">{preview ? <img src={preview} alt="" /> : <small>First product in stock</small>}</div>
                          <div className="field"><label>A product&apos;s photo</label>
                            <input list="prodnames" defaultValue={prod?.name ?? ""} placeholder="Type a product name"
                              onChange={(e) => { const p = byName.get(e.target.value); if (p) set(i, { picProduct: p.slug, pic: "" }); else if (!e.target.value) set(i, { picProduct: "" }); }} />
                          </div>
                          <div className="field"><label>or your own picture</label>
                            <input value={s.pic ?? ""} onChange={(e) => set(i, { pic: e.target.value })} placeholder="Upload, or paste a link from Media" />
                            <label className="btn btn-sm btn-line upbtn">Upload<input type="file" accept="image/*" hidden onChange={(e) => upload(i, e.target.files?.[0])} /></label>
                            {upMsg && <small>{upMsg}</small>}
                          </div>
                        </div>
                      </details>
                      <details className="cdet menucols">
                        <summary>Drop-down menu</summary>
                        <div className="fields">
                          <div className="field"><label>Top brands column</label>
                            <select className="sel" aria-label="Top brands column" value={s.brands?.length ? "pick" : "auto"} onChange={(e) => set(i, { brands: e.target.value === "pick" ? (brandsOf[s.from?.[0]?.slice(1) ?? s.slug] ?? []).slice(0, 7).map(([b]) => b) : [] })}>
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
                        {!!s.brands?.length && (() => {
                          const opts = brandsOf[s.from?.[0]?.slice(1) ?? s.slug] ?? [];
                          return (
                            <>
                              <datalist id={`brands-${i}`}>{opts.map(([b, n]) => <option key={b} value={b}>{`${n} products`}</option>)}</datalist>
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
                                  onChange={(e) => { const v = e.target.value; if (fromList(e) && opts.some(([b]) => b === v)) { if (!s.brands!.includes(v)) set(i, { brands: [...s.brands!, v] }); e.target.value = ""; } }}
                                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const v = e.currentTarget.value.trim(); if (v && !s.brands!.includes(v)) set(i, { brands: [...s.brands!, v] }); e.currentTarget.value = ""; } }} />
                              )}
                              <small className="hint">Up to 10. Brands with no products in this category are left out of the menu.</small>
                            </>
                          );
                        })()}
                      </details>
                    </>
                  )}
                  <details className="cdet" open={!s.cats.length && !s.subs.length}>
                    <summary>Which products go here <small>(advanced)</small></summary>
                    <p className="small">Products ticked with any of these product categories show in {s.name || "this category"}. Moving categories updates this for you.</p>
                    <CatPicker value={s.cats} all={known} counts={counts} onChange={(v) => set(i, { cats: v })} />
                    {s.subs.length > 0 && <p className="small" style={{ marginTop: 8 }}>Plus everything in its sub-categories: {uniq(s.subs.flatMap((x) => x.cats)).map((c) => `${c} (${counts[c] ?? 0})`).join(", ")}.</p>}
                  </details>
                  <div className="cacts">
                    {!s.deal && <button type="button" className="btn btn-sm btn-line" onClick={() => { set(i, { subs: [...s.subs, { name: "New sub-category", slug: freeSlug(s.subs, "new"), cats: [] }] }); setOpen({ i, j: s.subs.length }); }}>+ Add sub-category</button>}
                    {!s.deal && <button type="button" className="btn btn-sm btn-line danger" onClick={() => { if (confirm(`Remove "${s.name}"? Its products stay in the shop, and its old links go to the homepage.`)) { change(secs.filter((_, k) => k !== i)); setOpen(null); } }}>Remove</button>}
                  </div>
                </div>
              )}
              {s.subs.map((x, j) => {
                const subOpen = open?.i === i && open.j === j;
                return (
                  <div key={j}>
                    <div className={`crow csubr${x.hidden || s.hidden ? " off" : ""}${subOpen ? " open" : ""}${over === `s${i}-${j}` ? " over" : ""}`} {...dnd(`s${i}-${j}`, { i, j })}>
                      {handle({ i, j }, x.name)}
                      {arrows(j, s.subs.length, (by) => { set(i, { subs: move(s.subs, j, by) }); setOpen(null); })}
                      <span className="cname">{x.name || "(no name)"}</span>
                      <span className="ccount">{count(x.cats)}</span>
                      {eye(x.hidden, () => setSub(i, j, { hidden: !x.hidden }), x.name)}
                      {more({ i, j }, x.name)}
                    </div>
                    {subOpen && (
                      <div className="cpanel csubp">
                        <div className="fields">
                          <div className="field"><label>Name</label><input value={x.name} onChange={(e) => setSub(i, j, { name: e.target.value, ...(x.from?.length ? {} : { slug: slugOf(e.target.value) }) })} /></div>
                          <div className="field"><label>Web address</label><div className="catslug">/{s.slug}/<input value={x.slug} onChange={(e) => setSub(i, j, { slug: e.target.value })} aria-label="Sub-category address" /></div></div>
                        </div>
                        <div className="cmove">
                          <label>Move to
                            <select className="sel" defaultValue="" aria-label="Move to another category" onChange={(e) => e.target.value !== "" && moveSub(i, j, Number(e.target.value))}>
                              <option value="" disabled>Choose a category…</option>
                              {targets(i).map(({ s: t, k }) => <option key={k} value={k}>{t.name}</option>)}
                            </select>
                          </label>
                          <button type="button" className="btn btn-sm btn-line" onClick={() => toTop(i, j)}>Make it a top category</button>
                        </div>
                        <details className="cdet" open={!x.cats.length}>
                          <summary>Which products go here <small>(advanced)</small></summary>
                          <CatPicker value={x.cats} all={known} counts={counts} onChange={(v) => setSub(i, j, { cats: v })} />
                        </details>
                        <div className="cacts">
                          <button type="button" className="btn btn-sm btn-line danger" onClick={() => { if (confirm(`Remove "${x.name}"? Its products stay in ${s.name}.`)) { set(i, { subs: s.subs.filter((_, k) => k !== j) }); setOpen(null); } }}>Remove</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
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

/** "Move into…": put a whole category inside another one. */
function MoveInto({ targets, hasSubs, name, onMove }: { targets: { s: Sec; k: number }[]; hasSubs: boolean; name: string; onMove: (t: number, keep: boolean) => void }) {
  const [t, setT] = useState("");
  const [keep, setKeep] = useState(false);
  if (!targets.length) return null;
  return (
    <div className="cmove box">
      <label>Move {name ? `“${name}”` : "it"} into
        <select className="sel" value={t} onChange={(e) => setT(e.target.value)} aria-label="Move into another category">
          <option value="">Choose a category…</option>
          {targets.map(({ s, k }) => <option key={k} value={k}>{s.name}</option>)}
        </select>
      </label>
      {hasSubs && (
        <div className="cradio">
          <label><input type="radio" checked={!keep} onChange={() => setKeep(false)} /> As one sub-category “{name}”</label>
          <label><input type="radio" checked={keep} onChange={() => setKeep(true)} /> Keep its sub-categories</label>
        </div>
      )}
      <button type="button" className="btn btn-sm" disabled={t === ""} onClick={() => onMove(Number(t), keep)}>Move</button>
      <small>Its old links will forward to the new place after you save.</small>
    </div>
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
