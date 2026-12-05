import "server-only";
import { everyProduct, invalidateCatalogue, sectionOf } from "./catalogue";
import { db } from "./db";
import type { Product, Section } from "./types";

/**
 * Admin → SEO → Auto-fill: writes SEO for products that don't have it yet. Only empty fields are filled
 * (a keyword, title or description someone wrote by hand is never replaced), and only facts we already hold are used.
 */
const SIZE = /\s*[–-]?\s*\b\d+\s*(?:cans?|bottles?|btls?|packets?|pcs|pack)\s*x\s*[\d.]+\s*(?:ml|l|cl|g|kg)\b.*$|\s+\d+(?:\.\d+)?\s*(?:ml|l|cl|ltr|litre|liter)\b.*$/i;
const PROMO = /^.*?\b(?:sale|promo|curated pours)\b\s*[–-]\s*/i;
const money = (c: number) => "$" + (c / 100).toFixed(2).replace(/\.00$/, "");
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "").replace(/[,;:–-]$/, "") + ".");

/** The product's name without its size or promo label, e.g. "Chivas Regal 12 Years". */
export function keywordName(name: string) {
  const k = name.replace(PROMO, "").replace(SIZE, "").replace(/\s+/g, " ").trim();
  return k.length >= 3 ? k : name.trim();
}

export function seoTitleFor(p: Product, suffix: string) {
  const fits = (t: string) => { const full = `${t} ${suffix}`.trim(); return full.length >= 30 && full.length <= 60; };
  const base = keywordName(p.name);
  const size = p.size ? ` ${p.size}` : "";
  const options = [`${p.name} – Delivered in Singapore`, `${p.name} – Singapore Delivery`, `${base}${size} – Singapore Delivery`, `${base}${size} Singapore`, `${p.name}`, `${base}${size}`, base];
  const t = options.find(fits) ?? (`${base} ${suffix}`.length <= 65 ? base : clip(base, 60 - suffix.length));
  return `${t} ${suffix}`.trim();
}

export function seoDescriptionFor(p: Product) {
  const base = keywordName(p.name);
  const price = p.price ? ` for ${money(p.price)}` : "";
  let d = `Buy ${base}${p.size ? ` ${p.size}` : ""} in Singapore${price}. Same-day, 2-hour express or next-day delivery from DRINQ`;
  d += d.length < 120 ? ", free from $200." : ".";
  if (d.length < 110) d += " Earn DRINQ Rewards points on every order.";
  return clip(d, 158);
}

/** A factual paragraph from the product's own data, for descriptions under 50 words. */
export function moreAbout(p: Product, sections: Section[]) {
  const { section, sub } = sectionOf(p, sections);
  const range = sub?.name ?? section?.name ?? "";
  const soft = !!section && /mixers|party/.test(section.slug);
  const colour = p.specs.find(([k]) => /colou?r/i.test(k))?.[1];
  const notes = p.tastingNotes.split("\n").map((l) => l.trim()).filter(Boolean);
  const pack = /×/.test(p.size);
  const parts = [
    range ? `${keywordName(p.name)} is part of our ${range} range${p.origin ? `, from ${p.origin}` : ""}.` : p.origin ? `${keywordName(p.name)} comes from ${p.origin}.` : "",
    p.size || p.abv ? `It comes in ${pack ? `a pack of ${p.size}` : `a ${p.size || "standard"} bottle`}${p.abv ? ` at ${p.abv}% alcohol` : ""}${p.giftBox ? ", presented in a gift box" : ""}.` : "",
    colour ? `Colour: ${colour}.` : "",
    notes.length ? `Tasting notes: ${notes.join("; ").replace(/\.$/, "")}.` : "",
    `Order it from DRINQ for same-day, 2-hour express, 3-hour time slot or next-day delivery anywhere in Singapore, with free delivery on orders from $200, or collect it from our store at Ubi.`,
    soft ? `Every order earns DRINQ Rewards points.` : `Every order earns DRINQ Rewards points. You must be 18 or over to buy alcohol; please drink responsibly.`,
  ];
  return parts.filter(Boolean).join(" ");
}

export async function autoFillSeo() {
  const seo = await db.setting.findUnique({ where: { key: "seo" } });
  const suffix = (seo ? (JSON.parse(seo.value) as { titleSuffix?: string }).titleSuffix : undefined) ?? "| DRINQ";
  const { getSections } = await import("./categories");
  const sections = await getSections(true);
  let filled = 0, expanded = 0;
  for (const p of await everyProduct()) {
    const patch: Record<string, string> = {};
    if (!p.focusKeyword.trim()) patch.focusKeyword = keywordName(p.name).toLowerCase();
    if (!p.seoTitle.trim()) patch.seoTitle = seoTitleFor(p, suffix);
    if (!p.seoDescription.trim()) patch.seoDescription = seoDescriptionFor(p);
    if (words(p.description) < 50) {
      const more = moreAbout(p, sections);
      patch.description = p.description.trim() ? `${p.description.trim()}\n\n${more}` : more;
      expanded++;
    }
    if (Object.keys(patch).length) {
      await db.product.update({ where: { id: p.id }, data: patch });
      filled++;
    }
  }
  invalidateCatalogue();
  return { filled, expanded };
}
