import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostView } from "@/components/PostView";
import { autoDescription, postMeta } from "@/lib/post-meta";
import { publishedPost } from "@/lib/posts";
import { redirectIfMoved } from "@/lib/redirects";

type P = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";
const SITE = (process.env.SITE_URL || "https://drinq.sg").replace(/\/$/, "");

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await publishedPost((await params).slug);
  return p ? postMeta(p) : {};
}

export default async function BlogPost({ params }: P) {
  const { slug } = await params;
  const p = await publishedPost(slug);
  if (!p) { await redirectIfMoved(`/blog/${slug}`); notFound(); }
  const ld = {
    "@context": "https://schema.org", "@type": "BlogPosting", headline: p.title, description: autoDescription(p),
    datePublished: p.publishedAt?.toISOString(), dateModified: p.updatedAt.toISOString(),
    image: p.cover ? [p.cover.startsWith("/") ? SITE + p.cover : p.cover] : undefined,
    publisher: { "@type": "Organization", name: "DRINQ" }, mainEntityOfPage: `${SITE}/blog/${p.slug}`,
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <PostView post={p} />
    </>
  );
}
