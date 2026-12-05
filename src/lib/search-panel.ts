import "server-only";
import { allProducts, lite, treeCats, walkSubs } from "./catalogue";
import { bestSellers, getSections, sectionPic } from "./categories";
import { flagOf, splitOrigin } from "./countries";
import { getSetting } from "./settings";
import type { ProductLite } from "./types";

export type PanelCat = { label: string; href: string; pic: string; flag: string };
export type PanelBrand = { name: string; logo: string; href: string };
export type Panel = { popular: string[]; cats: PanelCat[]; brands: PanelBrand[]; featured: ProductLite[]; allCats: PanelCat[] };

/** Every category, sub-category and country a "Popular categories" chip can point at, for admin and the shop. */
export async function catChoices() {
  const [sections, all] = await Promise.all([getSections(), allProducts()]);
  const out: (PanelCat & { key: string })[] = [];
  for (const s of sections) {
    out.push({ key: `/${s.slug}`, label: s.name, href: `/${s.slug}`, pic: sectionPic(s, all), flag: "" });
    for (const w of walkSubs(s)) {
      const leaf = w.trail.at(-1)!, cs = new Set(treeCats(leaf));
      const pic = all.find((p) => p.inStock && p.thumb && p.categories.some((c) => cs.has(c)))?.thumb ?? "";
      out.push({ key: w.path, label: leaf.name, href: w.path, pic, flag: "" });
    }
  }
  const countries = [...new Set(all.map((p) => splitOrigin(p.origin).country).filter(Boolean))].sort();
  for (const c of countries) out.push({ key: `country:${c}`, label: c, href: `/search?q=${encodeURIComponent(c)}`, pic: "", flag: flagOf(c) });
  return out;
}

/** What the search panel shows before the customer types. */
export async function searchPanel(): Promise<Panel> {
  const [cfg, all] = await Promise.all([getSetting("search"), allProducts()]);
  const choices = await catChoices();
  const byKey = new Map(choices.map((c) => [c.key, c]));
  const cats = (cfg.cats.length ? cfg.cats.map((k) => byKey.get(k)).filter((c): c is PanelCat & { key: string } => !!c) : choices.filter((c) => !c.key.includes("/", 1) && !c.key.startsWith("country:")).slice(0, 8))
    .map(({ label, href, pic, flag }) => ({ label, href, pic, flag }));

  // Brands: as picked (with their logo), or the brands with the most products in stock.
  const counts = new Map<string, number>();
  all.forEach((p) => p.inStock && p.brand && counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1));
  const picked = cfg.brands.length ? cfg.brands : [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name]) => ({ name, logo: "" }));
  const brands = picked.map((b) => ({ ...b, href: `/search?q=${encodeURIComponent(b.name)}` }));

  const bySlug = new Map(all.map((p) => [p.slug, p]));
  const featured = cfg.featured.length
    ? cfg.featured.map((s) => bySlug.get(s)).filter((p) => !!p && p.inStock).slice(0, 9).map((p) => lite(p!))
    : (await bestSellers(9)).slice(0, 9).map(lite); // a hand-picked best-seller list can be longer than 9

  // Every category and country too, so typing "jap" can offer Japanese Whisky and Japan with their pictures.
  const allCats = choices.map(({ label, href, pic, flag }) => ({ label, href, pic, flag }));
  return { popular: cfg.popular.slice(0, 8), cats, brands, featured, allCats };
}
