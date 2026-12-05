import "server-only";
import seed from "@data/catalogue.json";
import { db } from "./db";
import { splitOrigin } from "./countries";
import { PRICES } from "./price-ranges";
import { volumeOf } from "./sizes";
import { decode } from "./text";
import type { Product, ProductLite, Section, Sub } from "./types";

/**
 * Products live in the database and are edited in /admin.
 * Reads are cached in memory for a short time; /admin clears the cache on every change.
 */
type Row = Awaited<ReturnType<typeof db.product.findMany>>[number];
const toProduct = (r: Row): Product => ({
  id: r.id, sku: r.sku, slug: r.slug, name: decode(r.name), brand: decode(r.brand), size: r.size,
  price: r.price, was: r.was, categories: r.categories ? r.categories.split("|") : [],
  image: r.image, thumb: r.thumb || r.image, inStock: r.inStock, active: r.active, rank: r.rank,
  description: r.description ?? "", tastingNotes: r.tastingNotes ?? "", origin: r.origin, abv: r.abv, giftBox: r.giftBox,
  seoTitle: r.seoTitle, seoDescription: r.seoDescription ?? "", focusKeyword: r.focusKeyword, noindex: r.noindex,
  specs: (() => { try { const v = JSON.parse(r.specs || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } })(),
});

let cache: { at: number; all: Product[] } | null = null;
const TTL = 60_000;

/** Every product, including hidden ones (for /admin). */
export async function everyProduct(): Promise<Product[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.all;
  const rows = await db.product.findMany({ orderBy: [{ rank: "asc" }, { name: "asc" }] });
  cache = { at: Date.now(), all: rows.map(toProduct) };
  return cache.all;
}
export const invalidateCatalogue = () => { cache = null; };

/** Products shown in the shop (not hidden). */
export const allProducts = async () => (await everyProduct()).filter((p) => p.active);
export const productBySlug = async (slug: string) => (await allProducts()).find((p) => p.slug === slug);
export const productById = async (id: string) => (await allProducts()).find((p) => p.id === id);

export const lite = (p: Product): ProductLite => ({
  id: p.id, slug: p.slug, name: p.name, brand: p.brand, size: p.size,
  price: p.price, was: p.was, thumb: p.thumb, inStock: p.inStock, rank: p.rank,
  origin: p.origin || undefined, giftBox: p.giftBox || undefined, cats: p.categories,
});

const hasAny = (p: Product, cats: string[]) => cats.some((c) => p.categories.includes(c));
/** A category's own product categories plus those of every sub-category under it, at any depth. */
export const treeCats = (n: { cats: string[]; subs?: Sub[] }): string[] => [...n.cats, ...(n.subs ?? []).flatMap(treeCats)];
export const inSection = (p: Product, s: Section) => hasAny(p, treeCats(s));
export const inSub = (p: Product, sub: Sub) => hasAny(p, treeCats(sub));

/** Every sub-category under a category, with its web address and the chain of names leading to it. */
export function walkSubs(s: Section): { path: string; trail: Sub[] }[] {
  const out: { path: string; trail: Sub[] }[] = [];
  const go = (list: Sub[] | undefined, base: string, trail: Sub[]) => (list ?? []).forEach((x) => {
    const path = `${base}/${x.slug}`, t = [...trail, x];
    out.push({ path, trail: t });
    go(x.subs, path, t);
  });
  go(s.subs, `/${s.slug}`, []);
  return out;
}

export const sectionProducts = async (s: Section) => (await allProducts()).filter((p) => inSection(p, s));
export const subProducts = async (sub: Sub) => (await allProducts()).filter((p) => inSub(p, sub));

export function sectionOf(p: Product, sections: Section[]) {
  const s = sections.find((x) => !x.deal && inSection(p, x));
  // The deepest chain of sub-categories the product sits in, e.g. Whisky → Single Malt.
  const trail: Sub[] = [];
  let list = s?.subs;
  for (;;) { const x: Sub | undefined = list?.find((y) => inSub(p, y)); if (!x) break; trail.push(x); list = x.subs; }
  return { section: s, sub: trail[0], trail };
}

const volumes = (items: Product[]) => {
  const m = new Map<string, number>();
  items.forEach((p) => { const v = p.size && volumeOf(p.size); if (v) m.set(v, (m.get(v) || 0) + 1); });
  return [...m].sort((a, b) => b[1] - a[1]);
};

export async function search(q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return (await allProducts()).filter((p) => {
    const hay = `${p.name} ${p.brand} ${p.categories.join(" ")} ${p.origin}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Small index the header search box uses in the browser. */
export const searchIndex = async () =>
  (await allProducts()).map((p) => ({
    i: p.id, s: p.slug, n: p.name, b: p.brand, t: p.thumb, p: p.price, w: p.was, z: p.size, r: p.rank, k: p.inStock ? 1 : 0, o: splitOrigin(p.origin).country,
  }));
export type SearchItem = Awaited<ReturnType<typeof searchIndex>>[number];

/** Menu counts and a picture per section and sub, for the header and category pages. */
export async function menu() {
  const { getSections, sectionPic } = await import("./categories");
  const [all, sections] = await Promise.all([allProducts(), getSections()]);
  return sections.map((s) => {
    const items = all.filter((p) => inSection(p, s));
    const tally = (key: "brand" | "size") => {
      const m = new Map<string, number>();
      items.forEach((p) => p[key] && m.set(p[key], (m.get(p[key]) || 0) + 1));
      return [...m].sort((a, b) => b[1] - a[1]);
    };
    return {
      name: s.name, slug: s.slug, deal: !!s.deal, count: items.length,
      pic: sectionPic(s, all),
      subs: s.subs.map((x) => {
        const ps = all.filter((p) => inSub(p, x));
        return { name: x.name, slug: x.slug, count: ps.length, pic: ps.find((p) => p.thumb)?.thumb ?? "" };
      }),
      // Every sub-category at any depth, for the search box's category suggestions.
      links: walkSubs(s).map((w) => ({ name: [...w.trail].reverse().map((x) => x.name).join(" · ") + ` · ${s.name}`, href: w.path })),
      brands: s.brands?.length
        ? s.brands.flatMap((b) => {
          // Use the brand exactly as written on the products, so the link's filter matches.
          const ps = items.filter((p) => p.brand.toLowerCase() === b.trim().toLowerCase());
          return ps.length ? [[ps[0].brand, ps.length] as [string, number]] : [];
        })
        : tally("brand").slice(0, 7),
      // The third column of the drop-down menu, as links into the category page's filters.
      extra: s.third === "none" ? null : s.third === "prices"
        ? { title: "Shop by price", links: PRICES.map(([label, lo, hi], i) => ({ label, n: items.filter((p) => p.price >= lo && p.price < hi).length, href: `/${s.slug}?price=${i}` })).filter((l) => l.n > 0) }
        : { title: "Popular sizes", links: volumes(items).slice(0, 5).map(([z, n]) => ({ label: z, n, href: `/${s.slug}?size=${encodeURIComponent(z)}` })) },
    };
  });
}
export type Menu = Awaited<ReturnType<typeof menu>>;

/** First start only: copy data/catalogue.json into the empty Product table. */
export async function seedProductsIfEmpty() {
  if ((await db.product.count()) > 0) return 0;
  type Seed = Omit<Product, "active">;
  const rows = (seed as Seed[]).map((p) => ({
    id: p.id, sku: p.sku, slug: p.slug, name: decode(p.name), brand: decode(p.brand), size: p.size,
    price: p.price, was: p.was, categories: p.categories.join("|"),
    image: p.image, thumb: p.thumb, inStock: p.inStock, active: true, rank: p.rank,
  }));
  for (let i = 0; i < rows.length; i += 100) await db.product.createMany({ data: rows.slice(i, i + 100) });
  invalidateCatalogue();
  return rows.length;
}

/** The product name without its size, e.g. "Johnnie Walker Black Label 700ML" → "johnnie walker black label". */
const baseName = (n: string) => n.toLowerCase()
  .replace(/[–-]\s*\d+\s*(cans?|bottles?|btls?|packets?|pcs|pack)\s*x\s*[\d.]+\s*(ml|l|cl|g|kg)\b/i, "")
  .replace(/\b\d+(\.\d+)?\s*(ml|l|cl|ltr|litre|liter)\b/gi, "")
  .replace(/\(bcrs\)/gi, "")
  .replace(/[^a-z0-9()]+/g, " ").trim();
const isPromo = (n: string) => /\b(sale|promo|curated pours)\b/i.test(n);
/** Rough millilitres in a listing, for sorting sizes (packs count every bottle). */
const totalMl = (size: string) => {
  const m = size.match(/(?:(\d+)\s*×\s*)?([\d.]+)\s*(ml|l|cl)/i);
  if (!m) return 0;
  const one = parseFloat(m[2]) * (/^l$/i.test(m[3]) ? 1000 : /^cl$/i.test(m[3]) ? 10 : 1);
  return one * (m[1] ? Number(m[1]) : 1);
};

/** Other sizes of the same product (same brand and name), smallest first, including this one. */
export async function sizesOf(p: Product) {
  if (isPromo(p.name)) return [];
  const key = baseName(p.name);
  const seen = new Set<string>();
  const list = (await allProducts())
    .filter((x) => x.brand.toLowerCase() === p.brand.toLowerCase() && !isPromo(x.name) && baseName(x.name) === key && x.size)
    .sort((a, b) => Number(b.id === p.id) - Number(a.id === p.id)) // keep this product if a size is listed twice
    .filter((x) => (seen.has(x.size.toLowerCase()) ? false : (seen.add(x.size.toLowerCase()), true)))
    .sort((a, b) => totalMl(a.size) - totalMl(b.size));
  return list.length > 1 ? list.map((x) => ({ slug: x.slug, size: x.size, price: x.price, inStock: x.inStock, current: x.id === p.id })) : [];
}
