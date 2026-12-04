import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { redirectIfMoved } from "@/lib/redirects";
import { CategoryView } from "@/components/CategoryView";
import { pageMeta } from "@/lib/page-meta";
import { findSection } from "@/lib/sections";

type P = { params: Promise<{ section: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const s = findSection((await params).section);
  return s ? pageMeta(`/${s.slug}`, { title: `${s.name} delivered in Singapore`, description: s.blurb }) : {};
}

export default async function SectionPage({ params }: P) {
  const { section } = await params;
  const s = findSection(section);
  if (!s) { await redirectIfMoved(`/${section}`); notFound(); }
  return <CategoryView section={s} />;
}
