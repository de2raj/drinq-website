import type { Metadata } from "next";
import { PostEdit } from "../../_content/views";

export const metadata: Metadata = { title: "New page" };
export const dynamic = "force-dynamic";

export default function New() {
  return <PostEdit type="page" saved={false} />;
}
