"use client";
import { useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { PRICES } from "@/lib/price-ranges";
import type { ProductLite } from "@/lib/types";
import { ProductCard } from "./ProductCard";
import { IconClose } from "./Icons";
import { flagOf, splitOrigin } from "@/lib/countries";
import { bySize, volumeOf } from "@/lib/sizes";

const PAGE = 24;
type Sort = "pop" | "lo" | "hi" | "az";
type State = { brands: string[]; kinds: string[]; countries: string[]; sizes: string[]; price: [number, number] | null; gift: boolean; stock: boolean; sort: Sort };
const EMPTY: State = { brands: [], kinds: [], countries: [], sizes: [], price: null, gift: false, stock: false, sort: "pop" };
type Skip = "b" | "k" | "c" | "z" | "p" | "g";

export { volumeOf };
const SEP = " › "; // a region is kept as "Italy › Tuscany" in the address bar
/** Does this product come from one of the ticked countries or regions? */
const fromPlace = (p: ProductLite, picked: string[]) => {
  const { country, region } = splitOrigin(p.origin);
  return picked.some((k) => k === country || (!!region && k === country + SEP + region));
};

/** ?price=30-60 (dollars). Older links (and the menu's "Shop by price") use ?price=1, a row of PRICES: turned into its range. */
function readPrice(v: string[]): [number, number] | null {
  const m = v[0]?.match(/^(\d+)-(\d+)$/);
  if (m) return [Number(m[1]), Number(m[2])];
  const rows = v.map(Number).filter((n) => Number.isInteger(n) && PRICES[n]);
  if (!rows.length) return null;
  return [Math.min(...rows.map((i) => PRICES[i][1])) / 100, Math.min(1e6, Math.max(...rows.map((i) => PRICES[i][2])) / 100)];
}

function readUrl(): State {
  const q = new URLSearchParams(location.search);
  return {
    brands: q.getAll("brand"), kinds: q.getAll("kind"), countries: q.getAll("country"), sizes: q.getAll("size"),
    price: readPrice(q.getAll("price")), gift: q.get("gift") === "1",
    stock: q.get("stock") === "1", sort: (["lo", "hi", "az"].includes(q.get("sort") || "") ? q.get("sort") : "pop") as Sort,
  };
}
function writeUrl(s: State) {
  const q = new URLSearchParams(location.search);
  ["brand", "kind", "country", "size", "price", "gift", "stock", "sort"].forEach((k) => q.delete(k));
  s.brands.forEach((b) => q.append("brand", b));
  s.kinds.forEach((b) => q.append("kind", b));
  s.countries.forEach((b) => q.append("country", b));
  s.sizes.forEach((z) => q.append("size", z));
  if (s.price) q.set("price", `${s.price[0]}-${s.price[1]}`);
  if (s.gift) q.set("gift", "1");
  if (s.stock) q.set("stock", "1");
  if (s.sort !== "pop") q.set("sort", s.sort);
  const qs = q.toString();
  history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : ""));
}

const tally = (list: ProductLite[], key: (p: ProductLite) => string | string[]) => {
  const m = new Map<string, number>();
  list.forEach((p) => { const k = key(p); (Array.isArray(k) ? k : [k]).forEach((v) => v && m.set(v, (m.get(v) || 0) + 1)); });
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

/** kinds: the "Type" choices for this page (product categories with a short label), e.g. Pale Lager, Stout. */
export function CategoryBrowser({ products, sizes: chosen = [], kinds = [] }: { products: ProductLite[]; sizes?: string[]; kinds?: { cat: string; label: string }[] }) {
  const [st, setSt] = useState<State>(EMPTY);
  const [shown, setShown] = useState(PAGE);
  const [sheet, setSheet] = useState(false);
  const [bq, setBq] = useState("");
  const [allBrands, setAllBrands] = useState(false);
  const [cq, setCq] = useState("");
  const [shut, setShut] = useState<string[]>([]);

  // Filters live in the address bar so Back, refresh and shared links keep them.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setSt(readUrl()); }, []);
  const update = (s: Partial<State>) => { const n = { ...st, ...s }; setSt(n); setShown(PAGE); writeUrl(n); };
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const kindCats = kinds.map((k) => k.cat);
  const kindsOf = (p: ProductLite) => (p.cats ?? []).filter((c) => kindCats.includes(c));

  const pass = (p: ProductLite, skip?: Skip) =>
    (skip === "b" || !st.brands.length || st.brands.includes(p.brand)) &&
    (skip === "k" || !st.kinds.length || kindsOf(p).some((c) => st.kinds.includes(c))) &&
    (skip === "c" || !st.countries.length || fromPlace(p, st.countries)) &&
    (skip === "z" || !st.sizes.length || st.sizes.includes(volumeOf(p.size))) &&
    (skip === "p" || !st.price || (p.price >= st.price[0] * 100 && p.price <= st.price[1] * 100)) &&
    (skip === "g" || !st.gift || !!p.giftBox) &&
    (!st.stock || p.inStock);

  const results = useMemo(() => {
    const r = products.filter((p) => pass(p));
    const by: Record<Sort, (a: ProductLite, b: ProductLite) => number> = {
      pop: (a, b) => a.rank - b.rank, lo: (a, b) => a.price - b.price, hi: (a, b) => b.price - a.price, az: (a, b) => a.name.localeCompare(b.name),
    };
    return r.sort((a, b) => Number(b.inStock) - Number(a.inStock) || by[st.sort](a, b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, st]);

  const brands = tally(products.filter((p) => pass(p, "b")), (p) => p.brand).sort((a, b) => a[0].localeCompare(b[0], "en", { sensitivity: "base" })); // A–Z
  const kindN = new Map(tally(products.filter((p) => pass(p, "k")), kindsOf));
  const kindList = kinds.filter((k) => kindN.get(k.cat) || st.kinds.includes(k.cat));
  // Countries A–Z, each with its regions; counts follow the other filters, so some can read (0).
  const placeN = new Map<string, number>();
  products.filter((p) => pass(p, "c")).forEach((p) => {
    const { country, region } = splitOrigin(p.origin);
    if (!country) return;
    placeN.set(country, (placeN.get(country) ?? 0) + 1);
    if (region) placeN.set(country + SEP + region, (placeN.get(country + SEP + region) ?? 0) + 1);
  });
  const tree = new Map<string, Set<string>>();
  products.forEach((p) => {
    const { country, region } = splitOrigin(p.origin);
    if (!country) return;
    if (!tree.has(country)) tree.set(country, new Set());
    if (region) tree.get(country)!.add(region);
  });
  const countries = [...tree].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([c, rs]) => ({ c, n: placeN.get(c) ?? 0, flag: flagOf(c), regions: [...rs].sort().map((r) => ({ r, n: placeN.get(c + SEP + r) ?? 0 })) }))
    .filter((x) => x.n > 0 || st.countries.some((k) => k === x.c || k.startsWith(x.c + SEP)));
  const cqL = cq.trim().toLowerCase();
  const shownCountries = cqL ? countries.filter((x) => x.c.toLowerCase().includes(cqL) || x.regions.some((r) => r.r.toLowerCase().includes(cqL))) : countries;
  const isShut = (g: string) => shut.includes(g);
  const head = (g: string, title: ReactNode) => (
    <h4><button type="button" className="fhead" aria-expanded={!isShut(g)} onClick={() => setShut(toggle(shut, g))}>{title}<i aria-hidden="true">{isShut(g) ? "+" : "—"}</i></button></h4>
  );
  // Sizes picked in admin show in their order (empty ones drop out); otherwise the 10 most common.
  const sizeTally = tally(products.filter((p) => pass(p, "z")), (p) => volumeOf(p.size));
  const sizes = chosen.length
    ? chosen.map((z) => [z, sizeTally.find(([x]) => x === z)?.[1] ?? 0] as [string, number]).filter(([z, n]) => n > 0 || st.sizes.includes(z))
    : sizeTally.slice(0, 10).sort((a, b) => bySize(a[0], b[0])); // the 10 most common, smallest first
  const liquid = sizes.every(([z]) => /(ml|cl|L)$/.test(z));
  // The slider runs from the cheapest to the dearest product on this page, in whole dollars.
  const cents = products.map((p) => p.price);
  const floor = cents.length ? Math.floor(Math.min(...cents) / 100) : 0;
  const ceil = cents.length ? Math.ceil(Math.max(...cents) / 100) : 0;
  const gifts = products.filter((p) => pass(p, "g") && p.giftBox).length;
  const anyGift = products.some((p) => p.giftBox) && !products.every((p) => p.giftBox);
  const nf = st.brands.length + st.kinds.length + st.countries.length + (st.price ? 1 : 0) + st.sizes.length + (st.gift ? 1 : 0) + (st.stock ? 1 : 0);
  const shownBrands = bq ? brands.filter(([b]) => b.toLowerCase().includes(bq.toLowerCase())) : allBrands ? brands : brands.filter(([b], i) => i < 8 || st.brands.includes(b)); // first 8 A–Z, plus any ticked further down
  const page = results.slice(0, shown);

  const filters = (
    <>
      <div className="fgroup">
        <div className="switch">In stock only <button className="tog" role="switch" aria-checked={st.stock} aria-label="In stock only" onClick={() => update({ stock: !st.stock })} /></div>
      </div>
      {brands.length > 1 && (
        <div className="fgroup">
          {head("b", "Brand")}
          {!isShut("b") && (<>
          {brands.length > 8 && <input className="bsearch" placeholder="Find a brand" value={bq} onChange={(e) => setBq(e.target.value)} aria-label="Find a brand" />}
          {shownBrands.map(([b, n]) => (
            <label key={b}><input type="checkbox" className="check" checked={st.brands.includes(b)} onChange={() => update({ brands: toggle(st.brands, b) })} />{b}<span>{n}</span></label>
          ))}
          {!bq && brands.length > 8 && <button className="more" onClick={() => setAllBrands(!allBrands)}>{allBrands ? "Show fewer brands" : `Show all ${brands.length} brands`}</button>}
          </>)}
        </div>
      )}
      {kindList.length > 0 && (
        <div className="fgroup">
          {head("k", "Type")}
          {!isShut("k") && (<>
          {kindList.map((k) => (
            <label key={k.cat}><input type="checkbox" className="check" checked={st.kinds.includes(k.cat)} onChange={() => update({ kinds: toggle(st.kinds, k.cat) })} />{k.label}<span>{kindN.get(k.cat) ?? 0}</span></label>
          ))}
          </>)}
        </div>
      )}
      {countries.length > 1 && (
        <div className="fgroup">
          {head("c", "Country of origin")}
          {!isShut("c") && (
            <>
              {countries.length > 6 && <input className="bsearch round" placeholder="Search" value={cq} onChange={(e) => setCq(e.target.value)} aria-label="Search countries" />}
              <div className="places">
                {shownCountries.map((x) => (
                  <div key={x.c}>
                    <label className={x.n ? "" : "zero"}>
                      <input type="checkbox" className="check" checked={st.countries.includes(x.c)} onChange={() => update({ countries: toggle(st.countries, x.c) })} />
                      {x.flag ? <img className="flag" src={x.flag} alt="" /> : <i className="flag" />}{x.c} <em>({x.n})</em>
                    </label>
                    {x.regions.map(({ r, n }) => {
                      const k = x.c + SEP + r;
                      return (
                        <label key={r} className={`region${n ? "" : " zero"}`}>
                          <input type="checkbox" className="check" checked={st.countries.includes(k)} onChange={() => update({ countries: toggle(st.countries, k) })} />
                          {x.flag ? <img className="flag" src={x.flag} alt="" /> : <i className="flag" />}{r} <em>({n})</em>
                        </label>
                      );
                    })}
                  </div>
                ))}
                {!shownCountries.length && <p className="small">No country matches “{cq}”.</p>}
              </div>
            </>
          )}
        </div>
      )}
      {sizes.length > 1 && (
        <div className="fgroup">
          {head("z", liquid ? "Volume" : "Size")}
          {!isShut("z") && (<>
          {sizes.map(([z, n]) => (
            <label key={z}><input type="checkbox" className="check" checked={st.sizes.includes(z)} onChange={() => update({ sizes: toggle(st.sizes, z) })} />{z}<span>{n}</span></label>
          ))}
          </>)}
        </div>
      )}
      <div className="fgroup">
        {head("p", "Price")}
          {!isShut("p") && (<>
        <PriceRange key={`${floor}-${ceil}-${st.price?.join("-") ?? ""}`} min={floor} max={ceil} value={st.price}
          onApply={(r) => update({ price: r && (r[0] > floor || r[1] < ceil) ? r : null })} />
        </>)}
      </div>
      {anyGift && (
        <div className="fgroup">
          {head("g", "Gift box")}
          {!isShut("g") && (<>
          <label><input type="checkbox" className="check" checked={st.gift} onChange={() => update({ gift: !st.gift })} />Comes in a gift box<span>{gifts}</span></label>
          </>)}
        </div>
      )}
    </>
  );

  const label = (c: string) => kinds.find((k) => k.cat === c)?.label ?? c;
  const chips: [string, () => void][] = [
    ...st.brands.map((b) => [b, () => update({ brands: toggle(st.brands, b) })] as [string, () => void]),
    ...st.kinds.map((b) => [label(b), () => update({ kinds: toggle(st.kinds, b) })] as [string, () => void]),
    ...st.countries.map((b) => [b.replace(SEP, ", "), () => update({ countries: toggle(st.countries, b) })] as [string, () => void]),
    ...st.sizes.map((z) => [z, () => update({ sizes: toggle(st.sizes, z) })] as [string, () => void]),
    ...(st.price ? [[`$${st.price[0]} – $${st.price[1] >= 1e6 ? "up" : st.price[1]}`, () => update({ price: null })] as [string, () => void]] : []),
    ...(st.gift ? [["Gift box", () => update({ gift: false })] as [string, () => void]] : []),
    ...(st.stock ? [["In stock", () => update({ stock: false })] as [string, () => void]] : []),
  ];

  return (
    <div className="layout">
      <aside className="filters" aria-label="Filters">{filters}</aside>
      <section>
        <div className="toolbar">
          <button className="fbtn" onClick={() => setSheet(true)}>Filter <b>{nf}</b></button>
          <span className="res">{results.length} {results.length === 1 ? "product" : "products"}{nf ? " match your filters" : ""}</span>
          <select className="sel" value={st.sort} onChange={(e) => update({ sort: e.target.value as Sort })} aria-label="Sort">
            <option value="pop">Sort: Best selling</option>
            <option value="lo">Price: low to high</option>
            <option value="hi">Price: high to low</option>
            <option value="az">Name: A to Z</option>
          </select>
        </div>
        {chips.length > 0 && (
          <div className="active">
            {chips.map(([l, f]) => <button key={l} className="achip" onClick={f}>{l} ✕</button>)}
            <button className="clear" onClick={() => update({ ...EMPTY, sort: st.sort })}>Clear all</button>
          </div>
        )}
        <div className="grid">
          {page.length ? page.map((p, i) => <ProductCard key={p.id} p={p} eager={i < 8} />) : (
            <div className="empty" style={{ gridColumn: "1/-1" }}>No products match. <button className="clear" onClick={() => update({ ...EMPTY, sort: st.sort })}>Clear filters</button></div>
          )}
        </div>
        <div className="loadmore">
          {results.length > shown ? (
            <>
              <span>Showing {page.length} of {results.length}</span>
              <div className="lbar"><i style={{ width: `${(page.length / results.length) * 100}%` }} /></div>
              <button className="btn" onClick={() => setShown(shown + PAGE)}>Load more</button>
            </>
          ) : results.length > 0 && <span>Showing all {results.length}</span>}
        </div>
      </section>

      <div className={`scrim ${sheet ? "on" : ""}`} onClick={() => setSheet(false)} />
      <div className={`fsheet ${sheet ? "on" : ""}`} aria-label="Filters" aria-hidden={!sheet} inert={!sheet}>
        <div className="top"><h3>Filters</h3><button className="icon-btn" aria-label="Close filters" onClick={() => setSheet(false)}><IconClose /></button></div>
        <div className="inner">{filters}</div>
        <div className="foot">
          <button className="btn btn-line" onClick={() => update({ ...EMPTY, sort: st.sort })}>Clear</button>
          <button className="btn" onClick={() => setSheet(false)}>Show {results.length} results</button>
        </div>
      </div>
    </div>
  );
}

/** Price: type a lowest and highest price and press OK, or drag the two handles. */
function PriceRange({ min, max, value, onApply }: { min: number; max: number; value: [number, number] | null; onApply: (r: [number, number] | null) => void }) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const [lo, setLo] = useState(value ? clamp(value[0]) : min);
  const [hi, setHi] = useState(value ? clamp(value[1]) : max);
  const [loT, setLoT] = useState(String(lo));
  const [hiT, setHiT] = useState(String(hi));
  if (max <= min) return null;
  const pct = (n: number) => ((n - min) / (max - min)) * 100;
  const apply = (a = lo, b = hi) => onApply([Math.min(a, b), Math.max(a, b)]);
  const fromText = () => {
    const a = clamp(Number(loT.replace(/[^\d.]/g, "")) || min), b = clamp(Number(hiT.replace(/[^\d.]/g, "")) || max);
    const [x, y] = [Math.floor(Math.min(a, b)), Math.ceil(Math.max(a, b))];
    setLo(x); setHi(y); setLoT(String(x)); setHiT(String(y)); apply(x, y);
  };
  const enter = (e: KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); fromText(); } };
  return (
    <div className="prange">
      <div className="prbox">
        <label><span>$</span><input inputMode="numeric" value={loT} aria-label="Lowest price" onChange={(e) => setLoT(e.target.value)} onKeyDown={enter} /></label>
        <i aria-hidden="true">–</i>
        <label><span>$</span><input inputMode="numeric" value={hiT} aria-label="Highest price" onChange={(e) => setHiT(e.target.value)} onKeyDown={enter} /></label>
        <button type="button" className="prok" onMouseDown={(e) => e.preventDefault()} onClick={fromText}>OK</button>
      </div>
      <div className="prslide" style={{ "--a": `${pct(lo)}%`, "--b": `${pct(hi)}%` } as CSSProperties}>
        <input type="range" min={min} max={max} value={lo} aria-label="Lowest price"
          onChange={(e) => { const n = Math.min(Number(e.target.value), hi); setLo(n); setLoT(String(n)); }}
          onPointerUp={() => apply()} onKeyUp={() => apply()} />
        <input type="range" min={min} max={max} value={hi} aria-label="Highest price"
          onChange={(e) => { const n = Math.max(Number(e.target.value), lo); setHi(n); setHiT(String(n)); }}
          onPointerUp={() => apply()} onKeyUp={() => apply()} />
      </div>
    </div>
  );
}
