import "server-only";
import { allProducts, inSection } from "./catalogue";
import { db } from "./db";
import { PAID_STATUSES } from "./order-status";
import { getSetting } from "./settings";
import type { Product, Section } from "./types";

/** The shop's categories in menu order. Hidden ones are left out unless `withHidden`. */
export async function getSections(withHidden = false): Promise<Section[]> {
  const { sections } = await getSetting("layout");
  return withHidden ? sections : sections.filter((s) => !s.hidden).map((s) => (s.subs.some((x) => x.hidden) ? { ...s, subs: s.subs.filter((x) => !x.hidden) } : s));
}
export const findSection = async (slug: string) => (await getSections()).find((s) => s.slug === slug);
export const dealSection = async () => (await getSections()).find((s) => s.deal);

/** The picture for a category: the chosen picture, else the chosen product's photo, else its first product in stock. */
export function sectionPic(s: Section, all: Product[]) {
  if (s.pic) return s.pic;
  const chosen = s.picProduct ? all.find((p) => p.slug === s.picProduct)?.thumb : "";
  return chosen || all.find((p) => p.inStock && p.thumb && inSection(p, s))?.thumb || "";
}

/**
 * The homepage "Best sellers" row: products picked by hand, or the most sold over the last 30 days
 * (paid, not test orders). Topped up with the usual order when there aren't enough sales yet.
 */
export async function bestSellers(n = 10): Promise<Product[]> {
  const [{ best }, all] = await Promise.all([getSetting("layout"), allProducts()]);
  const stock = all.filter((p) => p.inStock);
  const bySlug = new Map(stock.map((p) => [p.slug, p]));
  let picked: Product[];
  if (best.mode === "manual") {
    picked = best.slugs.map((s) => bySlug.get(s)).filter((p): p is Product => !!p);
    if (picked.length) return picked.slice(0, 20);
  } else {
    const since = new Date(Date.now() - 30 * 86400_000);
    const lines = await db.orderLine.findMany({
      where: { order: { status: { in: [...PAID_STATUSES] }, isTest: false, createdAt: { gte: since } } },
      select: { productId: true, qty: true },
    }).catch(() => []);
    const sold = new Map<string, number>();
    for (const l of lines) sold.set(l.productId, (sold.get(l.productId) ?? 0) + l.qty);
    picked = stock.filter((p) => sold.has(p.id)).sort((a, b) => sold.get(b.id)! - sold.get(a.id)! || a.rank - b.rank);
  }
  const seen = new Set(picked.map((p) => p.id));
  return [...picked, ...stock.filter((p) => !seen.has(p.id))].slice(0, n);
}
