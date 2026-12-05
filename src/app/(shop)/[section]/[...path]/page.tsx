import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { redirectIfMoved } from "@/lib/redirects";
import { CategoryView } from "@/components/CategoryView";
import { pageMeta } from "@/lib/page-meta";
import { findSection, findTrail } from "@/lib/categories";

/** A sub-category page at any depth: /spirits/whisky, /spirits/whisky/single-malt, … */
type P = { params: Promise<{ section: string; path: string[] }>; searchParams: Promise<{ type?: string | string[] }> };

async function find(params: P["params"]) {
  const { section, path } = await params;
  const s = await findSection(section);
  const trail = s ? findTrail(s, path) : null;
  return { s, trail, url: `/${section}/${path.join("/")}` };
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { s, trail, url } = await find(params);
  if (!s || !trail?.length) return {};
  const names = [...trail].reverse().map((x) => x.name).join(" — ");
  return pageMeta(url, { title: `${names} — ${s.name} delivered in Singapore`, description: s.blurb });
}

export default async function SubPage({ params, searchParams }: P) {
  const { s, trail, url } = await find(params);
  if (!s || !trail?.length) { await redirectIfMoved(url); notFound(); }
  const t = (await searchParams).type;
  return <CategoryView section={s} trail={trail} type={typeof t === "string" ? t : undefined} />;
}
