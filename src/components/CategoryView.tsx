import Link from "next/link";
import { inSub, lite, sectionProducts, treeCats } from "@/lib/catalogue";
import { getSections } from "@/lib/categories";
import type { Banner, Product, Section, Sub } from "@/lib/types";
import { CategoryBrowser } from "./CategoryBrowser";

/**
 * Type buttons inside a sub-category with no sub-categories of its own, from the product categories that feed it —
 * e.g. Whisky gets Single Malt, Blended, Bourbon… The one named like the sub-category itself ("Whisky") and any that
 * holds every product are left out.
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

/** One row of buttons: "All …" for the parent, then each sub-category under it. */
function Row({ label, href, all, list, base, current, products, first }: {
  label: string; href: string; all: number; list: Sub[]; base: string; current?: Sub; products: Product[]; first: boolean;
}) {
  return (
    <nav className={`subs${first ? "" : " types"}`} aria-label={`${label} types`}>
      <Link className="sub plain" href={href} aria-current={!current ? "page" : undefined}>{first ? "All" : `All ${label}`} <small>{all}</small></Link>
      {list.map((x) => {
        const ps = products.filter((p) => inSub(p, x));
        if (!ps.length && current?.slug !== x.slug) return null; // empty ones stay out of the shop until products are added
        const pic = ps.find((p) => p.thumb)?.thumb;
        return (
          <Link key={x.slug} className="sub" href={`${base}/${x.slug}`} aria-current={current?.slug === x.slug ? "page" : undefined}>
            {pic && <img src={pic} alt="" />}{x.name} <small>{ps.length}</small>
          </Link>
        );
      })}
    </nav>
  );
}

export async function CategoryView({ section, trail = [], type }: { section: Section; trail?: Sub[]; type?: string }) {
  const all = await sectionProducts(section);
  const here = trail.at(-1);
  const inHere = here ? all.filter((p) => inSub(p, here)) : all;
  const types = here && !here.subs?.length ? typesOf(here, inHere) : [];
  const picked = types.find((t) => t.cat === type);
  // Products picked in admin to show first lead "Best selling", in their order; the rest follow as usual.
  const pins = here ? here.pinned ?? [] : section.pinned ?? [];
  const products = (picked ? inHere.filter((p) => p.categories.includes(picked.cat)) : inHere).map(lite)
    .map((p) => { const i = pins.indexOf(p.slug); return i < 0 ? p : { ...p, rank: -100000 + i }; });

  // "Type" filter: product categories on these products that aren't a category of their own in the menu
  // (e.g. Pale Lager, Stout added to beers). Pages with type buttons already have them, so they get none.
  const placed = new Set((await getSections(true)).flatMap(treeCats));
  const word = here ? new RegExp(`\\s*\\b${here.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b\\s*`, "i") : null;
  const kindN = new Map<string, number>();
  if (!types.length) inHere.forEach((p) => p.categories.forEach((c) => { if (c && !placed.has(c)) kindN.set(c, (kindN.get(c) ?? 0) + 1); }));
  const kinds = [...kindN].filter(([, n]) => n < inHere.length).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([cat]) => ({ cat, label: (word ? cat.replace(word, " ").trim() : cat) || cat }));

  // Addresses along the way: /spirits, /spirits/whisky, /spirits/whisky/single-malt …
  const paths = trail.reduce<string[]>((acc, x) => [...acc, `${acc.at(-1)}/${x.slug}`], [`/${section.slug}`]);
  const rows: { label: string; href: string; all: number; list: Sub[]; current?: Sub }[] = [];
  if (section.subs.length) rows.push({ label: section.name, href: paths[0], all: all.length, list: section.subs, current: trail[0] });
  trail.forEach((x, k) => {
    if (x.subs?.some((y) => y === trail[k + 1] || all.some((p) => inSub(p, y)))) rows.push({ label: x.name, href: paths[k + 1], all: all.filter((p) => inSub(p, x)).length, list: x.subs, current: trail[k + 1] });
  });

  const banner = (here ? here.banner : section.banner) ?? null;
  return (
    <div className="wrap">
      <div className="crumbs">
        <Link href="/">Home</Link> / {here ? <Link href={paths[0]}>{section.name}</Link> : section.name}
        {trail.map((x, k) => <span key={x.slug}> / {k < trail.length - 1 ? <Link href={paths[k + 1]}>{x.name}</Link> : x.name}</span>)}
      </div>
      <div className="chero">
        <div><h1 className="display">{picked ? picked.cat : here ? here.name : section.name}</h1><p>{section.blurb}</p></div>
        <span className="count-pill">{products.length} products</span>
      </div>
      {rows.map((r, k) => <Row key={r.href} {...r} base={r.href} products={all} first={k === 0} />)}
      {types.length > 0 && here && (
        <nav className="subs types" aria-label={`${here.name} types`}>
          <Link className="sub plain" href={paths.at(-1)!} aria-current={!picked ? "page" : undefined}>All {here.name} <small>{inHere.length}</small></Link>
          {types.map((t) => (
            <Link key={t.cat} className="sub" href={`${paths.at(-1)}?type=${encodeURIComponent(t.cat)}`} aria-current={picked?.cat === t.cat ? "page" : undefined}>
              {t.pic && <img src={t.pic} alt="" />}{t.label} <small>{t.n}</small>
            </Link>
          ))}
        </nav>
      )}
      {banner && <CatBanner b={banner} />}
      <CategoryBrowser key={`${paths.at(-1)}:${picked?.cat ?? ""}`} products={products} sizes={(here ? here.sizes : section.sizes) ?? []} kinds={kinds} />
    </div>
  );
}

/** The category's banner: the phone picture on small screens, the computer one elsewhere; a link if one was set. */
function CatBanner({ b }: { b: Banner }) {
  const img = (
    <picture>
      {b.mobile && <source media="(max-width: 700px)" srcSet={b.mobile} />}
      <img src={b.pic} alt={b.alt ?? ""} />
    </picture>
  );
  if (!b.href) return <div className="cbanner">{img}</div>;
  return /^https?:/.test(b.href)
    ? <a className="cbanner" href={b.href} target="_blank" rel="noopener">{img}</a>
    : <Link className="cbanner" href={b.href}>{img}</Link>;
}
