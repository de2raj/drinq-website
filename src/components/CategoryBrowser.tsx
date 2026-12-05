"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PRICES } from "@/lib/price-ranges";
import type { ProductLite } from "@/lib/types";
import { ProductCard } from "./ProductCard";
import { IconClose } from "./Icons";
import { flagOf, splitOrigin } from "@/lib/countries";
import { volumeOf } from "@/lib/sizes";

const PAGE = 24;
type Sort = "pop" | "lo" | "hi" | "az";
type State = { brands: string[]; kinds: string[]; countries: string[]; sizes: string[]; prices: number[]; gift: boolean; stock: boolean; sort: Sort };
const EMPTY: State = { brands: [], kinds: [], countries: [], sizes: [], prices: [], gift: false, stock: false, sort: "pop" };
type Skip = "b" | "k" | "c" | "z" | "p" | "g";

export { volumeOf };
const SEP = " › "; // a region is kept as "Italy › Tuscany" in the address bar
/** Does this product come from one of the ticked countries or regions? */
const fromPlace = (p: ProductLite, picked: string[]) => {
  const { country, region } = splitOrigin(p.origin);
  return picked.some((k) => k === country || (!!region && k === country + SEP + region));
};

function readUrl(): State {
  const q = new URLSearchParams(location.search);
  return {
    brands: q.getAll("brand"), kinds: q.getAll("kind"), countries: q.getAll("country"), sizes: q.getAll("size"),
    prices: q.getAll("price").map(Number).filter((n) => PRICES[n]), gift: q.get("gift") === "1",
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
  s.prices.forEach((p) => q.append("price", String(p)));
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
    (skip === "p" || !st.prices.length || st.prices.some((i) => p.price >= PRICES[i][1] && p.price < PRICES[i][2])) &&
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

  const brands = tally(products.filter((p) => pass(p, "b")), (p) => p.brand);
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
    : sizeTally.slice(0, 10);
  const liquid = sizes.every(([z]) => /(ml|cl|L)$/.test(z));
  const priced = products.filter((p) => pass(p, "p"));
  const gifts = products.filter((p) => pass(p, "g") && p.giftBox).length;
  const anyGift = products.some((p) => p.giftBox) && !products.every((p) => p.giftBox);
  const nf = st.brands.length + st.kinds.length + st.countries.length + st.prices.length + st.sizes.length + (st.gift ? 1 : 0) + (st.stock ? 1 : 0);
  const shownBrands = bq ? brands.filter(([b]) => b.toLowerCase().includes(bq.toLowerCase())) : allBrands ? brands : brands.slice(0, 8);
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
        {PRICES.map(([label, lo, hi], i) => {
          const n = priced.filter((p) => p.price >= lo && p.price < hi).length;
          return n || st.prices.includes(i) ? (
            <label key={label}><input type="checkbox" className="check" checked={st.prices.includes(i)} onChange={() => update({ prices: toggle(st.prices, i) })} />{label}<span>{n}</span></label>
          ) : null;
        })}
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
    ...st.prices.map((i) => [PRICES[i][0], () => update({ prices: toggle(st.prices, i) })] as [string, () => void]),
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
