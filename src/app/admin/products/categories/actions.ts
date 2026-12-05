"use server";
import { revalidatePath } from "next/cache";
import { invalidateCatalogue } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { getSetting, saveSetting } from "@/lib/settings";
import { logActivity, requireStaff } from "@/lib/staff";
import type { Section, Sub } from "@/lib/types";

export type LayoutState = { ok?: string; error?: string };

/** Addresses the shop already uses, so a category can't take them. */
const RESERVED = new Set(["admin", "account", "cart", "checkout", "order", "p", "search", "blog", "delivery", "faq", "rewards", "api", "img", "product", "sitemap.xml", "robots.txt"]);
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const text = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const cats = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map((c) => text(c, 100)).filter(Boolean))];

/** A category or sub-category as the editor sends it. `from` = the addresses that should now lead to it (its old ones). */
type InSub = Omit<Sub, "subs"> & { from?: string[]; subs?: InSub[] };
type In = Omit<Section, "subs"> & { from?: string[]; subs?: InSub[] };

const paths = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => text(x, 400)).filter((x) => /^(\/[a-z0-9-]+)+$/.test(x));
/** Products to show first on a category's page (by web address), in order. */
const pins = (v: unknown) => { const l = cats(v).slice(0, 100); return l.length ? { pinned: l } : {}; };
const sizesOf = (v: unknown) => { const l = cats(v).slice(0, 40); return l.length ? { sizes: l } : {}; };
/** A banner: pictures from Media (or https), and a link inside the shop or to https. */
const pic = (v: unknown) => { const t = text(v, 500); return /^(\/img\/[\w-]+|https:\/\/\S+)$/.test(t) ? t : ""; };
const bannerOf = (v: unknown) => {
  const b = (v ?? {}) as Record<string, unknown>;
  const desk = pic(b.pic), mobile = pic(b.mobile), href = text(b.href, 400), alt = text(b.alt, 150);
  if (!desk && !mobile) return {};
  return { banner: { pic: desk || mobile, ...(mobile && mobile !== desk ? { mobile } : {}), ...(/^(\/[^\s]*|https:\/\/\S+)$/.test(href) ? { href } : {}), ...(alt ? { alt } : {}) } };
};
const MAX_NODES = 2000; // only a guard against a broken page sending nonsense; not a limit anyone will meet

export async function saveCategories(_: LayoutState, fd: FormData): Promise<LayoutState> {
  const me = await requireStaff("products");
  let raw: In[];
  try { raw = JSON.parse(String(fd.get("sections") ?? "[]")); } catch { return { error: "Something went wrong reading the categories. Reload and try again." }; }
  if (!Array.isArray(raw) || !raw.length) return { error: "Keep at least one category." };

  const before = (await getSetting("layout")).sections;
  const pages = new Set((await db.post.findMany({ where: { type: "page" }, select: { slug: true } }).catch(() => [])).map((p) => p.slug));
  // Old address → where it should lead now.
  const lead = new Map<string, string>();
  const live = new Set<string>();
  let nodes = 0;
  const fail = (error: string) => { throw new Error(error); };

  /** Checks and tidies sub-categories at any depth. `here` = this level's address, `shown` = where people land if hidden. */
  const tidySubs = (list: InSub[] | undefined, parentName: string, here: string, shown: string, parentLive: boolean): Sub[] => {
    const used = new Set<string>();
    return (list ?? []).map((x) => {
      if (++nodes > MAX_NODES) fail("That's too many categories to save at once.");
      const name = text(x.name, 60);
      if (!name) fail(`A sub-category of "${parentName}" has no name.`);
      const slug = slugify(text(x.slug) || name);
      if (!slug || used.has(slug)) fail(`Two sub-categories of "${parentName}" use the address ${slug || "(blank)"}. Rename one of them.`);
      used.add(slug);
      const path = `${here}/${slug}`;
      const isLive = parentLive && !x.hidden;
      if (isLive) live.add(path);
      const to = isLive ? path : shown;
      for (const f of paths(x.from)) lead.set(f, to);
      const subs = tidySubs(x.subs, name, path, to, isLive);
      return { name, slug, cats: cats(x.cats), ...(x.hidden ? { hidden: true } : {}), ...(subs.length ? { subs } : {}), ...pins(x.pinned), ...sizesOf(x.sizes), ...bannerOf(x.banner) };
    });
  };

  const used = new Set<string>();
  const out: Section[] = [];
  try {
    for (const s of raw) {
      if (++nodes > MAX_NODES) fail("That's too many categories to save at once.");
      const name = text(s.name, 60);
      if (!name) fail("Every category needs a name.");
      const slug = slugify(text(s.slug) || name);
      if (!slug) fail(`"${name}" needs a web address.`);
      if (RESERVED.has(slug) || pages.has(slug)) fail(`The address /${slug} is already used by another page. Choose another for "${name}".`);
      if (used.has(slug)) fail(`Two categories use the address /${slug}.`);
      used.add(slug);
      const path = `/${slug}`;
      if (!s.hidden) live.add(path);
      const to = s.hidden ? "/" : path;
      for (const f of paths(s.from)) lead.set(f, to);
      out.push({
        name, slug, blurb: text(s.blurb, 300), cats: cats(s.cats), subs: tidySubs(s.subs, name, path, to, !s.hidden),
        ...(paths(s.from).some((f) => before.find((b) => `/${b.slug}` === f)?.deal) || s.deal ? { deal: true } : {}),
        ...(s.hidden ? { hidden: true } : {}),
        ...(text(s.pic, 500) ? { pic: text(s.pic, 500) } : {}),
        ...(text(s.picProduct, 120) ? { picProduct: text(s.picProduct, 120) } : {}),
        ...(cats(s.brands).length ? { brands: cats(s.brands).slice(0, 10) } : {}),
        ...(s.third === "prices" || s.third === "none" ? { third: s.third } : {}),
        ...pins(s.pinned),
        ...sizesOf(s.sizes),
        ...bannerOf(s.banner),
      });
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
  if (before.some((b) => b.deal && !b.hidden) && !out.some((s) => s.deal)) return { error: "The Deals category can be renamed or hidden, but not removed." };

  // Removed ones: a sub-category leads to wherever the one above it went, a category to the homepage.
  const gone = (list: Sub[] | undefined, here: string) => (list ?? []).forEach((x) => {
    const p = `${here}/${x.slug}`;
    if (!lead.has(p)) lead.set(p, lead.get(here) ?? "/");
    gone(x.subs, p);
  });
  for (const b of before) {
    const top = `/${b.slug}`;
    if (!lead.has(top)) lead.set(top, "/");
    gone(b.subs, top);
  }
  let forwarded = 0;
  for (const [from, to] of lead) {
    if (from === to || live.has(from)) continue;
    await db.redirect.upsert({ where: { from }, create: { from, to }, update: { to } }).catch(() => {});
    // Older links that led to this address follow it too.
    await db.redirect.updateMany({ where: { to: from }, data: { to } }).catch(() => {});
    if (to !== "/") forwarded++;
  }
  // A path that is a live category again shouldn't keep sending people elsewhere.
  await db.redirect.deleteMany({ where: { from: { in: [...live] } } }).catch(() => {});

  const layout = await getSetting("layout");
  await saveSetting("layout", { ...layout, sections: out });
  invalidateCatalogue();
  await logActivity(me, `Saved shop categories${forwarded ? ` (${forwarded} old address${forwarded > 1 ? "es" : ""} forward to the new ones)` : ""}`, "/admin/products/categories");
  revalidatePath("/", "layout");
  return { ok: `Saved. ${forwarded ? "Old addresses forward to the new ones." : ""}`.trim() };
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

/**
 * Moves one product between shop categories by changing its own product categories: takes off `remove`, puts on `add`.
 * Saved straight away (it changes the product, not the menu).
 */
export async function retagProduct(slug: string, remove: string[], add: string): Promise<{ cats?: string[]; error?: string }> {
  const me = await requireStaff("products");
  const p = await db.product.findUnique({ where: { slug: text(slug, 200) } });
  if (!p) return { error: "That product no longer exists. Reload the page." };
  const off = new Set(cats(remove));
  const on = text(add, 100);
  const before = p.categories ? p.categories.split("|").filter(Boolean) : [];
  const after = [...new Set([...before.filter((c) => !off.has(c)), ...(on ? [on] : [])])];
  if (after.join("|") === before.join("|")) return { cats: before };
  await db.product.update({ where: { id: p.id }, data: { categories: after.join("|") } });
  invalidateCatalogue();
  await logActivity(me, `${p.name}: product categories ${before.join(", ") || "(none)"} → ${after.join(", ") || "(none)"}`, `/admin/products/${p.id}`);
  revalidatePath("/", "layout");
  return { cats: after };
}
