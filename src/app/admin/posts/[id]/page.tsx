import type { Metadata } from "next";
import { PostEdit } from "../../_content/views";

export const metadata: Metadata = { title: "Edit post" };
export const dynamic = "force-dynamic";

export default async function Edit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const id = Number((await params).id);
  return <PostEdit type="post" id={Number.isInteger(id) ? id : -1} saved={(await searchParams).saved === "1"} />;
}
