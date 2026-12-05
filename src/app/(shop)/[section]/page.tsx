import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { redirectIfMoved } from "@/lib/redirects";
import { CategoryView } from "@/components/CategoryView";
import { PostView } from "@/components/PostView";
import { pageMeta } from "@/lib/page-meta";
import { postMeta } from "@/lib/post-meta";
import { publishedPage } from "@/lib/posts";
import { findSection } from "@/lib/categories";

type P = { params: Promise<{ section: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { section } = await params;
  const s = await findSection(section);
  if (s) return pageMeta(`/${s.slug}`, { title: `${s.name} delivered in Singapore`, description: s.blurb });
  const page = await publishedPage(section);
  return page ? postMeta(page) : {};
}

export default async function SectionPage({ params }: P) {
  const { section } = await params;
  const s = await findSection(section);
  if (!s) {
    // Not a category: maybe a page written in Admin → Pages (About, Terms…).
    const page = await publishedPage(section);
    if (page) return <PostView post={page} />;
    await redirectIfMoved(`/${section}`);
    notFound();
  }
  return <CategoryView section={s} />;
}
