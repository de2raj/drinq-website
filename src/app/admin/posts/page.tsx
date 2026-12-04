import type { Metadata } from "next";
import { PostList } from "../_content/views";

export const metadata: Metadata = { title: "Blog posts" };
export const dynamic = "force-dynamic";

export default async function List({ searchParams }: { searchParams: Promise<{ q?: string; f?: string }> }) {
  const sp = await searchParams;
  return <PostList type="post" q={String(sp.q ?? "").trim()} f={sp.f === "published" || sp.f === "draft" ? sp.f : "all"} />;
}
