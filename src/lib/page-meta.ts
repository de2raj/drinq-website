import "server-only";
import type { Metadata } from "next";
import { getSetting } from "./settings";

/**
 * Page title/description for categories and info pages: what's set in Admin → SEO for this path,
 * else the page's own defaults. Titles get the site suffix (e.g. "| DRINQ").
 */
export async function pageMeta(path: string, fallback: { title: string; description: string }): Promise<Metadata> {
  const seo = await getSetting("seo");
  const own = seo.pages[path];
  const t = own?.title?.trim() || fallback.title;
  const title = seo.titleSuffix && !t.includes(seo.titleSuffix) ? `${t} ${seo.titleSuffix}` : t;
  const description = own?.description?.trim() || fallback.description;
  return {
    title: { absolute: title }, description,
    alternates: { canonical: path },
    openGraph: { title, description, ...(seo.shareImage ? { images: [seo.shareImage] } : {}) },
    ...(own?.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
