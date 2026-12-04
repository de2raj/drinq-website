import Link from "next/link";
import { renderMarkdown } from "@/lib/posts";

type Post = { type: string; title: string; content: string | null; cover: string; publishedAt: Date | null };

/** A page or blog post as shoppers see it. */
export function PostView({ post }: { post: Post }) {
  const blog = post.type === "post";
  return (
    <div className="wrap">
      <article className="info post">
        <div className="crumbs"><Link href="/">Home</Link>{blog && <> / <Link href="/blog">Blog</Link></>} / {post.title}</div>
        <h1 className="display">{post.title}</h1>
        {blog && post.publishedAt && <p className="pdate">{post.publishedAt.toLocaleDateString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "long", year: "numeric" })}</p>}
        {post.cover && <img className="pcover" src={post.cover} alt="" />}
        <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(post.content ?? "") }} />
      </article>
    </div>
  );
}
