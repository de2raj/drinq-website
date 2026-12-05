import type { Metadata } from "next";
import { MenuEditor } from "@/components/MenuEditor";
import { db } from "@/lib/db";
import { getSections } from "@/lib/categories";
import { getSetting } from "@/lib/settings";
import { saveMenus } from "./actions";

export const metadata: Metadata = { title: "Menus" };
export const dynamic = "force-dynamic";

export default async function Menus({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [menus, posts] = await Promise.all([getSetting("menus"), db.post.findMany({ where: { status: "published" }, select: { type: true, slug: true, title: true } })]);
  // Quick picks for "+ Add link".
  const suggestions = [
    ...(await getSections()).map((s) => ({ label: s.name, href: `/${s.slug}` })),
    { label: "Delivery", href: "/delivery" }, { label: "FAQ", href: "/faq" }, { label: "DRINQ Rewards", href: "/rewards" }, { label: "Blog", href: "/blog" },
    ...posts.map((p) => ({ label: p.title, href: p.type === "post" ? `/blog/${p.slug}` : `/${p.slug}` })),
  ];
  return (
    <div className="wrap admin">
      {(await searchParams).saved && <div className="notice">Menus saved.</div>}
      <p className="snote">The category bar is built from your categories automatically. Here you choose the other links: the two footer columns and the links at the bottom of the phone menu.</p>
      <MenuEditor initial={menus} suggestions={suggestions} action={saveMenus} />
    </div>
  );
}
