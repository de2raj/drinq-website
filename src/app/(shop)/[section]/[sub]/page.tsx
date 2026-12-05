import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { redirectIfMoved } from "@/lib/redirects";
import { CategoryView } from "@/components/CategoryView";
import { pageMeta } from "@/lib/page-meta";
import { findSection } from "@/lib/categories";

type P = { params: Promise<{ section: string; sub: string }>; searchParams: Promise<{ type?: string | string[] }> };

async function find(params: P["params"]) {
  const { section, sub } = await params;
  const s = await findSection(section);
  return { s, x: s?.subs.find((x) => x.slug === sub) };
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { s, x } = await find(params);
  return s && x ? pageMeta(`/${s.slug}/${x.slug}`, { title: `${x.name} — ${s.name} delivered in Singapore`, description: s.blurb }) : {};
}

export default async function SubPage({ params, searchParams }: P) {
  const { s, x } = await find(params);
  if (!s || !x) { const { section, sub } = await params; await redirectIfMoved(`/${section}/${sub}`); notFound(); }
  const t = (await searchParams).type;
  return <CategoryView section={s} sub={x} type={typeof t === "string" ? t : undefined} />;
}
