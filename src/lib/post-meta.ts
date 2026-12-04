import "server-only";
import type { Metadata } from "next";
import { getSetting } from "./settings";

type Post = { type: string; slug: string; title: string; excerpt: string | null; content: string | null; cover: string; seoTitle: string; seoDescription: string | null; noindex: boolean };

export const postPath = (p: { type: string; slug: string }) => (p.type === "post" ? `/blog/${p.slug}` : `/${p.slug}`);
const plain = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*_>`~-]+/g, " ").replace(/\s+/g, " ").trim();
export const autoDescription = (p: Pick<Post, "excerpt" | "content">) => {
  const t = plain(p.excerpt || p.content || "");
  return t.length <= 158 ? t : t.slice(0, 157).replace(/\s+\S*$/, "") + "…";
};

export async function postMeta(p: Post): Promise<Metadata> {
  const seo = await getSetting("seo");
  const t = p.seoTitle.trim() || p.title;
  const title = seo.titleSuffix && !t.includes(seo.titleSuffix) ? `${t} ${seo.titleSuffix}` : t;
  const description = p.seoDescription?.trim() || autoDescription(p);
  const image = p.cover || seo.shareImage;
  return {
    title: { absolute: title }, description,
    alternates: { canonical: postPath(p) },
    openGraph: { title, description, type: p.type === "post" ? "article" : "website", ...(image ? { images: [image] } : {}) },
    ...(p.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
