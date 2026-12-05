"use client";
import { useState, type ChangeEvent, type ReactNode } from "react";
import { uploadMedia } from "@/app/admin/_content/actions";
import { prepare } from "@/lib/photo";
import type { SearchSettings } from "@/lib/settings";

type Choice = { key: string; label: string; pic: string; flag: string };
type Prod = { slug: string; name: string; thumb: string };

const move = <T,>(list: T[], i: number, by: number) => {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};
/** True when the change came from picking a suggestion in the list, not from typing letters. */
const fromList = (e: ChangeEvent<HTMLInputElement>) => { const t = (e.nativeEvent as InputEvent).inputType; return !t || t === "insertReplacementText"; };

/** One ordered list: numbered items with ↑ ↓ ×, and a box to add more (pick from the list, or type and press Enter). */
function Ordered<T>({ id, items, render, keyOf, onChange, options, toItem, placeholder, max }: {
  id: string; items: T[]; render: (x: T, i: number) => ReactNode; keyOf: (x: T) => string; onChange: (v: T[]) => void;
  options: string[]; toItem: (text: string) => T | null; placeholder: string; max: number;
}) {
  const add = (text: string) => { const x = toItem(text.trim()); if (x && !items.some((y) => keyOf(y) === keyOf(x)) && items.length < max) onChange([...items, x]); };
  return (
    <>
      {items.length > 0 && (
        <div className="bestlist sedlist">
          {items.map((x, i) => (
            <span key={keyOf(x)} className="bestitem">
              <b className="pinno">{i + 1}</b>{render(x, i)}
              <button type="button" aria-label="Move up" disabled={!i} onClick={() => onChange(move(items, i, -1))}>↑</button>
              <button type="button" aria-label="Move down" disabled={i === items.length - 1} onClick={() => onChange(move(items, i, 1))}>↓</button>
              <button type="button" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}>×</button>
            </span>
          ))}
        </div>
      )}
      {items.length < max ? (
        <>
          <datalist id={id}>{options.map((o) => <option key={o} value={o} />)}</datalist>
          <input className="brandadd" list={id} placeholder={placeholder} aria-label={placeholder}
            onChange={(e) => { if (fromList(e) && options.includes(e.target.value)) { add(e.target.value); e.target.value = ""; } }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(e.currentTarget.value); e.currentTarget.value = ""; } }} />
        </>
      ) : <p className="small">That&apos;s the most this part shows ({max}).</p>}
    </>
  );
}

function Part({ title, hint, auto, children }: { title: string; hint: string; auto?: string[]; children: ReactNode }) {
  return (
    <div className="panel sedpart">
      <h3>{title}</h3>
      <p className="small">{hint}</p>
      {auto && auto.length > 0 && <p className="small sedauto">Automatic right now: {auto.join(", ")}.</p>}
      {children}
    </div>
  );
}

export function SearchEditor({ initial, choices, brands, products, auto, action }: {
  initial: SearchSettings; choices: Choice[]; brands: string[]; products: Prod[];
  auto: { cats: string[]; brands: string[]; featured: string[] }; action: (fd: FormData) => void;
}) {
  const [v, setV] = useState<SearchSettings>(initial);
  const [msg, setMsg] = useState("");
  const set = (p: Partial<SearchSettings>) => setV({ ...v, ...p });
  // Same names can appear twice (a sub-category and a country); show where each one lives.
  const choiceName = (c: Choice) => (c.key.startsWith("country:") ? `${c.label} (country)` : `${c.label} (${c.key})`);
  const byName = new Map(choices.map((c) => [choiceName(c), c]));
  const byKey = new Map(choices.map((c) => [c.key, c]));
  const prodByName = new Map(products.map((p) => [p.name, p]));
  const prodBySlug = new Map(products.map((p) => [p.slug, p]));

  const uploadLogo = async (i: number, file?: File) => {
    if (!file) return;
    setMsg("Uploading logo…");
    const fd = new FormData();
    fd.set("file", file.type === "image/svg+xml" ? file : await prepare(file));
    const r = await uploadMedia(fd);
    setMsg(r.error ?? "");
    if (r.url) set({ brands: v.brands.map((b, j) => (j === i ? { ...b, logo: r.url! } : b)) });
  };

  return (
    <form action={action} className="sedit">
      <input type="hidden" name="search" value={JSON.stringify(v)} />

      <Part title="Popular searches" hint="Words customers can tap to search, e.g. Glenfiddich, Champagne, Soju. Up to 8. Leave empty to hide this part.">
        <Ordered id="sed-pop" items={v.popular} keyOf={(x) => x.toLowerCase()} render={(x) => x} onChange={(popular) => set({ popular })}
          options={[]} toItem={(t) => t || null} placeholder="+ Type a search word, then press Enter" max={8} />
      </Part>

      <Part title="Popular categories" hint="Chips with a picture, or a flag for countries. Any category, sub-category or country. Up to 12." auto={v.cats.length ? undefined : auto.cats}>
        <Ordered id="sed-cats" items={v.cats} keyOf={(x) => x}
          render={(k) => { const c = byKey.get(k); return <>{c?.flag ? <img className="flag" src={c.flag} alt="" /> : c?.pic ? <img src={c.pic} alt="" /> : null}{c?.label ?? `${k} (no longer in the shop)`}</>; }}
          onChange={(cats) => set({ cats })} options={choices.filter((c) => !v.cats.includes(c.key)).map(choiceName)}
          toItem={(t) => byName.get(t)?.key ?? null} placeholder="+ Add a category or country (type, then pick it)" max={12} />
      </Part>

      <Part title="Popular brands" hint="Brand tiles. Upload a logo for each, or the name shows in bold letters. Best logo: a wide picture on a plain background, about 400 × 160 px. Up to 9." auto={v.brands.length ? undefined : auto.brands}>
        <Ordered id="sed-brands" items={v.brands} keyOf={(x) => x.name.toLowerCase()}
          render={(b, i) => (
            <>
              {b.logo ? <img className="sedlogo" src={b.logo} alt="" /> : null}{b.name}
              <label className="sedup">{b.logo ? "Change logo" : "Logo"}<input type="file" accept="image/*" hidden onChange={(e) => uploadLogo(i, e.target.files?.[0])} /></label>
              {b.logo && <button type="button" className="sedtext" onClick={() => set({ brands: v.brands.map((x, j) => (j === i ? { ...x, logo: "" } : x)) })}>No logo</button>}
            </>
          )}
          onChange={(brands) => set({ brands })} options={brands.filter((b) => !v.brands.some((x) => x.name.toLowerCase() === b.toLowerCase()))}
          toItem={(t) => { const name = brands.find((b) => b.toLowerCase() === t.toLowerCase()); return name ? { name, logo: "" } : null; }}
          placeholder="+ Add a brand (type, then pick it)" max={9} />
        {msg && <p className="small">{msg}</p>}
      </Part>

      <Part title="Featured products" hint="Shown on the right with price and + Add. Sold-out ones are skipped. Up to 9." auto={v.featured.length ? undefined : auto.featured}>
        <Ordered id="sed-feat" items={v.featured} keyOf={(x) => x}
          render={(s) => { const p = prodBySlug.get(s); return <>{p?.thumb && <img src={p.thumb} alt="" />}{p?.name ?? `${s} (sold out or removed)`}</>; }}
          onChange={(featured) => set({ featured })} options={products.filter((p) => !v.featured.includes(p.slug)).map((p) => p.name)}
          toItem={(t) => prodByName.get(t)?.slug ?? null} placeholder="+ Add a product (type, then pick it)" max={9} />
      </Part>

      <div className="cfoot"><button className="btn">Save search panel</button></div>
    </form>
  );
}
