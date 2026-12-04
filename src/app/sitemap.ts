import type { MetadataRoute } from "next";
import { allProducts } from "@/lib/catalogue";
import { SECTIONS } from "@/lib/sections";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** sitemap.xml for Google: home, categories, info pages and every product shown in the shop (unless hidden from Google). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = (process.env.SITE_URL || "https://drinq.sg").replace(/\/$/, "");
  const [products, seo] = await Promise.all([allProducts(), getSetting("seo")]);
  const hidden = (path: string) => !!seo.pages[path]?.noindex;
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: `${site}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    ...SECTIONS.flatMap((s) => [`/${s.slug}`, ...s.subs.map((x) => `/${s.slug}/${x.slug}`)])
      .filter((p) => !hidden(p)).map((p) => ({ url: site + p, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
    ...["/delivery", "/rewards", "/faq", "/contact", "/terms", "/privacy"].filter((p) => !hidden(p))
      .map((p) => ({ url: site + p, changeFrequency: "monthly" as const, priority: 0.4 })),
  ];
  const items = products.filter((p) => !p.noindex).map((p) => ({ url: `${site}/p/${p.slug}`, lastModified: now, changeFrequency: "weekly" as const, priority: p.inStock ? 0.7 : 0.3 }));
  return [...pages, ...items];
}
