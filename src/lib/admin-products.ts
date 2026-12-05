import "server-only";
import type { Section, Sub } from "./types";

const treeCats = (n: { cats: string[]; subs?: Sub[] }): string[] => [...n.cats, ...(n.subs ?? []).flatMap(treeCats)];

const pretty = (c: string) => (c === c.toUpperCase() ? c.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) : c);

export type CatItem = { value: string; label: string; depth?: number; note?: string };

/**
 * Category checkboxes for the edit page, laid out like the shop's menu: one box per category and
 * sub-category (indented under its parent). The value is the product category behind it; when a shop
 * category uses more than one, the extra ones show as their own boxes with a note.
 */
export const categoryGroups = (sections: Section[]) => sections.map((s) => {
  const seen = new Set<string>();
  const items: CatItem[] = [];
  const add = (value: string, label: string, depth: number, note?: string) => {
    if (!seen.has(value)) { seen.add(value); items.push({ value, label, depth, ...(note ? { note } : {}) }); }
  };
  const one = (name: string, cats: string[], depth: number, top: boolean) => {
    cats.forEach((c, i) => {
      if (i === 0) add(c, top ? `${name} (main page only)` : name, depth);
      else add(c, pretty(c), depth, `also shows in ${name}`);
    });
  };
  const walk = (list: Section["subs"], depth: number) => list.forEach((x) => {
    if (x.cats.length) one(x.name, x.cats, depth, false);
    else if (x.subs?.length) items.push({ value: "", label: x.name, depth }); // a heading with no box of its own
    walk(x.subs ?? [], depth + 1);
  });
  walk(s.subs, 0);
  if (s.cats.length) one(s.name, s.cats, 0, s.subs.length > 0);
  return { section: s.name, items };
});

export const toCents = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[$,\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "product";

/** The Products list's search and filter, shared by the list and by bulk edit "all that match". */
export const PRODUCT_FILTERS = [
  ["all", "All"], ["in", "In stock"], ["out", "Sold out"], ["sale", "On sale"], ["hidden", "Hidden"], ["noerp", "Not in ERP"],
] as const;
export type ProductFilter = (typeof PRODUCT_FILTERS)[number][0];
type P = { name: string; brand: string; sku: string; active: boolean; inStock: boolean; price: number; was: number; categories: string[] };

export function productTests(isErp: (sku: string) => boolean): Record<ProductFilter, (p: P) => boolean> {
  return {
    all: () => true, in: (p) => p.active && p.inStock, out: (p) => p.active && !p.inStock,
    sale: (p) => p.was > p.price, hidden: (p) => !p.active, noerp: (p) => !isErp(p.sku),
  };
}
export function searchProducts<T extends P>(all: T[], q: string, sec: string, sections: Section[]) {
  const section = sections.find((s) => s.slug === sec);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hasAny = (p: T, cats: string[]) => p.categories.some((c) => cats.includes(c));
  return all.filter((p) =>
    (!section || hasAny(p, treeCats(section))) &&
    words.every((w) => `${p.name} ${p.brand} ${p.sku}`.toLowerCase().includes(w)));
}
