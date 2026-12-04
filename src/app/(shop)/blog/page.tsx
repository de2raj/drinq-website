import Link from "next/link";
import { pageMeta } from "@/lib/page-meta";
import { autoDescription } from "@/lib/post-meta";
import { publishedPosts } from "@/lib/posts";

export const generateMetadata = () => pageMeta("/blog", { title: "Blog: drinks guides, cocktails and news", description: "Guides, cocktail recipes and news from DRINQ, Singapore's drinks delivery." });
export const dynamic = "force-dynamic";

export default async function Blog() {
  const posts = await publishedPosts();
  return (
    <div className="wrap">
      <div className="crumbs"><Link href="/">Home</Link> / Blog</div>
      <div className="chero"><h1 className="display">Blog</h1><p>Guides, cocktail ideas and news from DRINQ.</p></div>
      {posts.length ? (
        <div className="bloglist">
          {posts.map((p) => (
            <Link key={p.id} href={`/blog/${p.slug}`} className="bcard">
              {p.cover ? <img src={p.cover} alt="" /> : <span className="bph" />}
              <span className="btxt">
                <small>{p.publishedAt?.toLocaleDateString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "short", year: "numeric" })}</small>
                <b>{p.title}</b>
                <span>{autoDescription(p)}</span>
              </span>
            </Link>
          ))}
        </div>
      ) : <p>No posts yet. Check back soon.</p>}
    </div>
  );
}
