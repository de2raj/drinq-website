import type { MetadataRoute } from "next";
import { allProducts } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { getSections } from "@/lib/categories";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** sitemap.xml for Google: home, categories, info pages and every product shown in the shop (unless hidden from Google). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = (process.env.SITE_URL || "https://drinq.sg").replace(/\/$/, "");
  const [products, seo, posts, sections] = await Promise.all([
    allProducts(), getSetting("seo"),
    db.post.findMany({ where: { status: "published", noindex: false }, select: { type: true, slug: true, updatedAt: true } }).catch(() => []),
    getSections(),
  ]);
  const hidden = (path: string) => !!seo.pages[path]?.noindex;
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: `${site}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    ...sections.flatMap((s) => [`/${s.slug}`, ...s.subs.map((x) => `/${s.slug}/${x.slug}`)])
      .filter((p) => !hidden(p)).map((p) => ({ url: site + p, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
    ...["/delivery", "/rewards", "/faq", "/blog"].filter((p) => !hidden(p))
      .map((p) => ({ url: site + p, changeFrequency: "monthly" as const, priority: 0.4 })),
  ];
  const items = products.filter((p) => !p.noindex).map((p) => ({ url: `${site}/p/${p.slug}`, lastModified: now, changeFrequency: "weekly" as const, priority: p.inStock ? 0.7 : 0.3 }));
  const written = posts.map((p) => ({ url: `${site}${p.type === "post" ? "/blog/" : "/"}${p.slug}`, lastModified: p.updatedAt, changeFrequency: "monthly" as const, priority: p.type === "post" ? 0.6 : 0.4 }));
  return [...pages, ...written, ...items];
}
