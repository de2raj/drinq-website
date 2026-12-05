"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { slugify } from "@/lib/posts";
import { getSections } from "@/lib/categories";
import { logActivity, requireStaff } from "@/lib/staff";
import { can, type Area } from "@/lib/roles";

export type PostFormState = { error?: string; values?: Record<string, string> };

// Addresses the site already uses, so a page can't take them over.
const TAKEN = new Set(["admin", "account", "cart", "checkout", "order", "p", "search", "blog", "faq", "rewards", "api", "img", "sitemap.xml", "robots.txt"]);
const taken = async (slug: string) => TAKEN.has(slug) || (await getSections(true)).some((s) => s.slug === slug);
const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);
const listOf = (type: string) => (type === "post" ? "/admin/posts" : "/admin/pages");

export async function savePost(_: PostFormState, fd: FormData): Promise<PostFormState> {
  const me = await requireStaff("content");
  const id = Number(fd.get("id")) || 0;
  const type = fd.get("type") === "post" ? "post" : "page";
  const values = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const title = str(fd, "title", 200);
  const slug = slugify(str(fd, "slug", 80) || title);
  const status = fd.get("intent") === "draft" ? "draft" : fd.get("intent") === "publish" ? "published" : str(fd, "status", 20) === "published" ? "published" : "draft";
  if (!title) return { error: "Please give it a title.", values };
  if (type === "page" && (await taken(slug))) return { error: `The address /${slug} is already used by the shop. Choose another.`, values };
  const clash = await db.post.findFirst({ where: { type, slug, NOT: { id } } });
  if (clash) return { error: `Another ${type === "post" ? "post" : "page"} already uses the address "${slug}".`, values };

  const data = {
    type, slug, title, status,
    excerpt: str(fd, "excerpt", 500) || null,
    content: String(fd.get("content") ?? "").slice(0, 100_000),
    cover: str(fd, "cover", 400),
    seoTitle: str(fd, "seoTitle", 120),
    seoDescription: str(fd, "seoDescription", 320) || null,
    focusKeyword: str(fd, "focusKeyword", 80),
    noindex: fd.get("noindex") === "on",
  };
  const before = id ? await db.post.findUnique({ where: { id } }) : null;
  const publishedAt = status === "published" ? before?.publishedAt ?? new Date() : before?.publishedAt ?? null;
  const saved = before
    ? await db.post.update({ where: { id }, data: { ...data, publishedAt } })
    : await db.post.create({ data: { ...data, publishedAt } });
  const kind = type === "post" ? "blog post" : "page";
  const verb = !before ? (status === "published" ? "Published new" : "Drafted new") : before.status !== status ? (status === "published" ? "Published" : "Unpublished") : "Edited";
  await logActivity(me, `${verb} ${kind} "${title}"`, `${listOf(type)}/${saved.id}`);
  revalidatePath("/", "layout");
  redirect(`${listOf(type)}/${saved.id}?saved=1`);
}

export async function deletePost(fd: FormData) {
  const me = await requireStaff("content");
  const id = Number(fd.get("id"));
  const p = id ? await db.post.findUnique({ where: { id } }) : null;
  if (p) {
    await db.post.delete({ where: { id } });
    await logActivity(me, `Deleted ${p.type === "post" ? "blog post" : "page"} "${p.title}"`);
  }
  revalidatePath("/", "layout");
  redirect(listOf(p?.type ?? "page"));
}

/** Upload a picture into the media library; returns its address. */
export async function uploadMedia(fd: FormData): Promise<{ url?: string; error?: string }> {
  const me = await requireStaff("any");
  if (!["content", "products"].some((a) => can(me.role, a as Area))) return { error: "You don't have access to upload pictures." };
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a picture." };
  if (!/^image\/(jpeg|png|webp|gif|svg\+xml)$/.test(file.type)) return { error: "Pictures must be JPG, PNG, WebP, GIF or SVG." };
  if (file.size > 6 * 1024 * 1024) return { error: "That picture is over 6 MB. Please make it smaller." };
  const img = await db.productImage.create({ data: { type: file.type, data: Buffer.from(await file.arrayBuffer()) } });
  await db.media.create({ data: { imageId: img.id, name: file.name.slice(0, 200), type: file.type, size: file.size, alt: str(fd, "alt", 200) } });
  await logActivity(me, `Uploaded picture ${file.name.slice(0, 80)}`, "/admin/media");
  revalidatePath("/admin/media");
  return { url: `/img/${img.id}` };
}
