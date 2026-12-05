import Link from "next/link";
import { inSub, lite, sectionProducts } from "@/lib/catalogue";
import type { Product, Section, Sub } from "@/lib/types";
import { CategoryBrowser } from "./CategoryBrowser";

/**
 * Type buttons inside a sub-category, from the product categories that feed it — e.g. Spirits → Whisky gets
 * Single Malt, Blended, Bourbon… The one named like the sub-category itself ("Whisky") and any that holds every product are left out.
 */
function typesOf(sub: Sub, inSubList: Product[]) {
  const word = new RegExp(`\\b${sub.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  const types = sub.cats
    .filter((c) => c.toLowerCase() !== sub.name.toLowerCase())
    .map((c) => {
      const ps = inSubList.filter((p) => p.categories.includes(c));
      return { cat: c, label: c.replace(word, "").replace(/\s+/g, " ").trim() || c, n: ps.length, pic: ps.find((p) => p.thumb)?.thumb };
    })
    .filter((t) => t.n > 0 && t.n < inSubList.length);
  return types.length >= 2 ? types : [];
}

export async function CategoryView({ section, sub, type }: { section: Section; sub?: Sub; type?: string }) {
  const all = await sectionProducts(section);
  const inSubList = sub ? all.filter((p) => inSub(p, sub)) : all;
  const types = sub ? typesOf(sub, inSubList) : [];
  const picked = types.find((t) => t.cat === type);
  const products = (picked ? inSubList.filter((p) => p.categories.includes(picked.cat)) : inSubList).map(lite);
  const total = all.length;
  return (
    <div className="wrap">
      <div className="crumbs">
        <Link href="/">Home</Link> / {sub ? <><Link href={`/${section.slug}`}>{section.name}</Link> / {sub.name}</> : section.name}
      </div>
      <div className="chero">
        <div><h1 className="display">{picked ? picked.cat : sub ? sub.name : section.name}</h1><p>{section.blurb}</p></div>
        <span className="count-pill">{products.length} products</span>
      </div>
      {section.subs.length > 0 && (
        <nav className="subs" aria-label={`${section.name} types`}>
          <Link className="sub plain" href={`/${section.slug}`} aria-current={!sub ? "page" : undefined}>All <small>{total}</small></Link>
          {section.subs.map((x) => {
            const ps = all.filter((p) => inSub(p, x));
            const pic = ps.find((p) => p.thumb)?.thumb;
            return (
              <Link key={x.slug} className="sub" href={`/${section.slug}/${x.slug}`} aria-current={sub?.slug === x.slug ? "page" : undefined}>
                {pic && <img src={pic} alt="" />}{x.name} <small>{ps.length}</small>
              </Link>
            );
          })}
        </nav>
      )}
      {types.length > 0 && sub && (
        <nav className="subs types" aria-label={`${sub.name} types`}>
          <Link className="sub plain" href={`/${section.slug}/${sub.slug}`} aria-current={!picked ? "page" : undefined}>All {sub.name} <small>{inSubList.length}</small></Link>
          {types.map((t) => (
            <Link key={t.cat} className="sub" href={`/${section.slug}/${sub.slug}?type=${encodeURIComponent(t.cat)}`} aria-current={picked?.cat === t.cat ? "page" : undefined}>
              {t.pic && <img src={t.pic} alt="" />}{t.label} <small>{t.n}</small>
            </Link>
          ))}
        </nav>
      )}
      <CategoryBrowser key={`${sub?.slug ?? section.slug}:${picked?.cat ?? ""}`} products={products} />
    </div>
  );
}
