import "server-only";
import type { Section, Sub } from "./types";

const treeCats = (n: { cats: string[]; subs?: Sub[] }): string[] => [...n.cats, ...(n.subs ?? []).flatMap(treeCats)];

const pretty = (c: string) => (c === c.toUpperCase() ? c.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) : c);

/**
 * Category checkboxes for the edit page, grouped by menu section:
 * one box per sub-category, then any section-wide category ("Whisky (general)").
 */
export const categoryGroups = (sections: Section[]) => sections.map((s) => {
  const seen = new Set<string>();
  const items: { value: string; label: string }[] = [];
  const add = (value: string, label: string) => { if (!seen.has(value)) { seen.add(value); items.push({ value, label }); } };
  const walk = (list: Section["subs"], pre: string) => list.forEach((x) => {
    const name = pre ? `${pre} › ${x.name}` : x.name;
    x.cats.forEach((c) => add(c, x.cats.length > 1 ? `${name} · ${pretty(c)}` : name));
    walk(x.subs ?? [], name);
  });
  walk(s.subs, "");
  s.cats.forEach((c, i) => add(c, i === 0 ? `${pretty(c)} (general)` : pretty(c)));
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
