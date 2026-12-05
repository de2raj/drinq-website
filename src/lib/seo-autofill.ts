import "server-only";
import { everyProduct, invalidateCatalogue } from "./catalogue";
import { db } from "./db";
import { notesProse } from "./tasting";
import type { Product } from "./types";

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

/**
 * A paragraph in plain sentences from the tasting notes, added to short descriptions. It leaves out what the product page
 * already shows (size, alcohol, origin, colour, gift box, delivery), so nothing is said twice. "" when there are no notes.
 */
export function moreAbout(p: Product) {
  return notesProse(p.tastingNotes);
}

/** The fact-list paragraph earlier versions of auto-fill wrote ("… is part of our … range … Every order earns …"). */
function oldAuto(p: Product, t: string) {
  const name = keywordName(p.name);
  const starts = [`${name} is part of our `, `${name} comes from `, "It comes in ", "Colour: ", "Tasting notes: ", "Order it from DRINQ "];
  return starts.some((s) => t.startsWith(s)) && /Every order earns DRINQ Rewards points\.( You must be 18 or over to buy alcohol; please drink responsibly\.)?$/.test(t);
}

export async function autoFillSeo() {
  const seo = await db.setting.findUnique({ where: { key: "seo" } });
  const suffix = (seo ? (JSON.parse(seo.value) as { titleSuffix?: string }).titleSuffix : undefined) ?? "| DRINQ";
  let filled = 0, expanded = 0;
  for (const p of await everyProduct()) {
    const patch: Record<string, string> = {};
    if (!p.focusKeyword.trim()) patch.focusKeyword = keywordName(p.name).toLowerCase();
    if (!p.seoTitle.trim()) patch.seoTitle = seoTitleFor(p, suffix);
    if (!p.seoDescription.trim()) patch.seoDescription = seoDescriptionFor(p);
    // Take out any paragraph an earlier auto-fill wrote, then add the notes paragraph if the description is still short.
    const paras = p.description.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean);
    const kept = paras.filter((t) => !oldAuto(p, t));
    const more = moreAbout(p);
    if (more && !kept.includes(more) && words(kept.join(" ")) < 50) kept.push(more);
    const description = kept.join("\n\n");
    if (description !== paras.join("\n\n")) {
      patch.description = description;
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
