import type { Metadata } from "next";
import Link from "next/link";
import { BestSellersEditor, CategoriesEditor } from "@/components/CategoriesEditor";
import { bestSellers, getSections } from "@/lib/categories";
import { everyProduct, inSection } from "@/lib/catalogue";
import { getSetting } from "@/lib/settings";
import { saveBestSellers, saveCategories } from "./actions";

export const metadata: Metadata = { title: "Categories", robots: { index: false } };
export const dynamic = "force-dynamic";

/** The shop menu: categories, sub-categories, their pictures, and the homepage best sellers. */
export default async function Categories() {
  const [layout, sections, all, auto] = await Promise.all([getSetting("layout"), getSections(true), everyProduct(), bestSellers()]);
  const counts: Record<string, number> = {};
  for (const p of all) if (p.active) for (const c of p.categories) counts[c] = (counts[c] ?? 0) + 1;
  // Brands in each category, most products first, for the "Top brands" picker.
  const brandsOf: Record<string, [string, number][]> = {};
  for (const s of sections) {
    const m = new Map<string, number>();
    for (const p of all) if (p.active && p.brand && inSection(p, s)) m.set(p.brand, (m.get(p.brand) ?? 0) + 1);
    brandsOf[s.slug] = [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }
  const prodCats = all.filter((p) => p.active).map((p) => p.categories);
  const products = all.filter((p) => p.active).map((p) => ({ id: p.id, slug: p.slug, name: p.name, thumb: p.thumb, cats: p.categories, size: p.size, inStock: p.inStock }));
  const lite = (p: { slug: string; name: string; thumb: string }) => ({ slug: p.slug, name: p.name, thumb: p.thumb });
  return (
    <div className="wrap admin">
      <div className="ohead"><div><Link className="u" href="/admin/products">← Products</Link><h2 className="display atitle">Categories</h2></div></div>
      <p className="small" style={{ marginBottom: 16 }}>
        The order here is the order in the shop&apos;s menu and homepage. Drag a row by its ⠿ handle to move it: drop it on another row and it goes just above it; drop a sub-category on a category to move it there, or on the strip at the top to make it a main category. Click ••• on a row to rename it, move it into another
        category, change its picture or drop-down menu, or remove it. Old links keep working after any change.
      </p>
      <CategoriesEditor initial={sections} allCats={Object.keys(counts).sort()} counts={counts} prodCats={prodCats} products={products} brandsOf={brandsOf} action={saveCategories} />
      <BestSellersEditor mode={layout.best.mode} slugs={layout.best.slugs} products={products} auto={auto.map(lite)} action={saveBestSellers} />
    </div>
  );
}
