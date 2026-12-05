import type { Metadata } from "next";
import { SearchEditor } from "@/components/SearchEditor";
import { allProducts } from "@/lib/catalogue";
import { catChoices, searchPanel } from "@/lib/search-panel";
import { getSetting } from "@/lib/settings";
import { saveSearch } from "./actions";

export const metadata: Metadata = { title: "Search" };
export const dynamic = "force-dynamic";

export default async function SearchAdmin({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [cfg, all, choices, auto] = await Promise.all([getSetting("search"), allProducts(), catChoices(), searchPanel()]);
  const counts = new Map<string, number>();
  all.forEach((p) => p.brand && counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1));
  const brands = [...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([b]) => b);
  const products = all.filter((p) => p.inStock).map((p) => ({ slug: p.slug, name: p.name, thumb: p.thumb }));
  return (
    <div className="wrap admin">
      {(await searchParams).saved && <div className="notice">Search panel saved. The shop shows it within a minute.</div>}
      <p className="snote">This is what customers see when they click the search bar, before they type. Pick what you want to push, in the order you want it. Anything left empty is filled in automatically.</p>
      <SearchEditor
        initial={cfg} choices={choices.map(({ key, label, pic, flag }) => ({ key, label, pic, flag }))} brands={brands} products={products}
        auto={{ cats: auto.cats.map((c) => c.label), brands: auto.brands.map((b) => b.name), featured: auto.featured.map((p) => p.name) }}
        action={saveSearch}
      />
    </div>
  );
}
