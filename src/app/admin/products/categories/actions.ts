"use server";
import { revalidatePath } from "next/cache";
import { invalidateCatalogue } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { getSetting, saveSetting } from "@/lib/settings";
import { logActivity, requireStaff } from "@/lib/staff";
import type { Section } from "@/lib/types";

export type LayoutState = { ok?: string; error?: string };

/** Addresses the shop already uses, so a category can't take them. */
const RESERVED = new Set(["admin", "account", "cart", "checkout", "order", "p", "search", "blog", "delivery", "faq", "rewards", "api", "img", "product", "sitemap.xml", "robots.txt"]);
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const text = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const cats = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map((c) => text(c, 100)).filter(Boolean))];

type In = Omit<Section, "subs"> & { was?: string; subs: (Section["subs"][number] & { was?: string })[] };

export async function saveCategories(_: LayoutState, fd: FormData): Promise<LayoutState> {
  const me = await requireStaff("products");
  let raw: In[];
  try { raw = JSON.parse(String(fd.get("sections") ?? "[]")); } catch { return { error: "Something went wrong reading the categories. Reload and try again." }; }
  if (!Array.isArray(raw) || !raw.length) return { error: "Keep at least one category." };

  const before = (await getSetting("layout")).sections;
  const pages = new Set((await db.post.findMany({ where: { type: "page" }, select: { slug: true } }).catch(() => [])).map((p) => p.slug));
  const moves: [string, string][] = [];
  const used = new Set<string>();
  const out: Section[] = [];
  for (const s of raw.slice(0, 30)) {
    const name = text(s.name, 60);
    if (!name) return { error: "Every category needs a name." };
    const slug = slugify(text(s.slug) || name);
    if (!slug) return { error: `"${name}" needs a web address.` };
    if (RESERVED.has(slug) || pages.has(slug)) return { error: `The address /${slug} is already used by another page. Choose another for "${name}".` };
    if (used.has(slug)) return { error: `Two categories use the address /${slug}.` };
    used.add(slug);
    const subUsed = new Set<string>();
    const subs = [];
    for (const x of (s.subs ?? []).slice(0, 30)) {
      const sname = text(x.name, 60);
      if (!sname) return { error: `A sub-category of "${name}" has no name.` };
      const sslug = slugify(text(x.slug) || sname);
      if (!sslug || subUsed.has(sslug)) return { error: `Two sub-categories of "${name}" use the address ${sslug || "(blank)"}.` };
      subUsed.add(sslug);
      subs.push({ name: sname, slug: sslug, cats: cats(x.cats) });
      // A renamed address keeps working: the old one sends people to the new one.
      const wasSec = s.was ? slugify(s.was) : slug, wasSub = x.was ? slugify(x.was) : "";
      if (wasSub && (wasSec !== slug || wasSub !== sslug)) moves.push([`/${wasSec}/${wasSub}`, `/${slug}/${sslug}`]);
    }
    if (s.was && slugify(s.was) !== slug) moves.push([`/${slugify(s.was)}`, `/${slug}`]);
    out.push({
      name, slug, blurb: text(s.blurb, 300), cats: cats(s.cats), subs,
      ...(before.find((b) => b.slug === (s.was || slug))?.deal || s.deal ? { deal: true } : {}),
      ...(s.hidden ? { hidden: true } : {}),
      ...(text(s.pic, 500) ? { pic: text(s.pic, 500) } : {}),
      ...(text(s.picProduct, 120) ? { picProduct: text(s.picProduct, 120) } : {}),
      ...(cats(s.brands).length ? { brands: cats(s.brands).slice(0, 10) } : {}),
      ...(s.third === "prices" || s.third === "none" ? { third: s.third } : {}),
    });
  }
  if (before.some((b) => b.deal) && !out.some((s) => s.deal)) return { error: "The Deals category can be renamed or hidden, but not removed." };

  for (const [from, to] of moves) {
    await db.redirect.upsert({ where: { from }, create: { from, to }, update: { to } }).catch(() => {});
  }
  // A path that is a live category again shouldn't keep sending people elsewhere.
  const live = out.flatMap((s) => [`/${s.slug}`, ...s.subs.map((x) => `/${s.slug}/${x.slug}`)]);
  await db.redirect.deleteMany({ where: { from: { in: live } } }).catch(() => {});

  const layout = await getSetting("layout");
  await saveSetting("layout", { ...layout, sections: out });
  invalidateCatalogue();
  await logActivity(me, `Saved shop categories${moves.length ? ` (${moves.length} address${moves.length > 1 ? "es" : ""} changed, old links forward)` : ""}`, "/admin/products/categories");
  revalidatePath("/", "layout");
  return { ok: `Saved. ${moves.length ? "Old addresses now forward to the new ones." : ""}`.trim() };
}

export async function saveBestSellers(_: LayoutState, fd: FormData): Promise<LayoutState> {
  const me = await requireStaff("products");
  const mode = fd.get("mode") === "manual" ? "manual" : "auto";
  let slugs: string[] = [];
  try { slugs = (JSON.parse(String(fd.get("slugs") ?? "[]")) as unknown[]).map((s) => text(s, 120)).filter(Boolean).slice(0, 20); } catch {}
  if (mode === "manual" && !slugs.length) return { error: "Pick at least one product, or choose Automatic." };
  const layout = await getSetting("layout");
  await saveSetting("layout", { ...layout, best: { mode, slugs } });
  await logActivity(me, `Set homepage best sellers to ${mode === "auto" ? "automatic" : `${slugs.length} hand-picked products`}`, "/admin/products/categories");
  revalidatePath("/");
  return { ok: "Saved." };
}
