/**
 * SEO helpers shared by the shop (page titles, descriptions, Google product data)
 * and by admin (Google preview and the SEO check). No server-only imports, so the admin form can use them too.
 */
import type { SeoSettings } from "./settings";

type P = { name: string; brand: string; price: number; size: string; description: string; seoTitle: string; seoDescription: string; focusKeyword: string; image: string; noindex: boolean; inStock: boolean };

const money = (c: number) => "$" + (c / 100).toFixed(2).replace(/\.00$/, "");
const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");
const plain = (s: string) => s.replace(/\s+/g, " ").trim();

/** The title Google shows: the SEO title if set, else "<name> | Delivered in Singapore", plus the site suffix. */
export function productTitle(p: Pick<P, "name" | "seoTitle">, seo: Pick<SeoSettings, "titleSuffix">) {
  const t = p.seoTitle.trim() || `${p.name} | Delivered in Singapore`;
  return seo.titleSuffix && !t.includes(seo.titleSuffix) ? `${t} ${seo.titleSuffix}` : t;
}

/** The description Google shows: the SEO description if set, else built from the product. */
export function productDescription(p: Pick<P, "name" | "price" | "description" | "seoDescription">) {
  if (p.seoDescription.trim()) return plain(p.seoDescription);
  const lead = `Buy ${p.name} in Singapore for ${p.price ? money(p.price) : "free"}. Same-day, 2-hour express and next-day delivery.`;
  const more = plain(p.description);
  return clip(more ? `${lead} ${more}` : lead, 158);
}

export type Check = { ok: boolean; warn?: boolean; text: string };

/** Yoast-style checklist for one product. */
export function productChecks(p: P, seo: Pick<SeoSettings, "titleSuffix">): { score: number; label: string; checks: Check[] } {
  const title = productTitle(p, seo);
  const desc = productDescription(p);
  const kw = p.focusKeyword.trim().toLowerCase();
  const words = plain(p.description).split(" ").filter(Boolean).length;
  const checks: Check[] = [
    { ok: !!kw, warn: !kw, text: kw ? `Focus keyword: "${p.focusKeyword.trim()}"` : "Add a focus keyword (the phrase people search for)" },
    ...(kw ? [
      { ok: title.toLowerCase().includes(kw), text: title.toLowerCase().includes(kw) ? "Keyword is in the SEO title" : "Put the keyword in the SEO title" },
      { ok: desc.toLowerCase().includes(kw), text: desc.toLowerCase().includes(kw) ? "Keyword is in the description" : "Put the keyword in the meta description" },
    ] : []),
    { ok: title.length >= 30 && title.length <= 65, text: title.length > 65 ? `SEO title is long (${title.length} characters, Google cuts at about 60)` : title.length < 30 ? `SEO title is short (${title.length} characters)` : `SEO title length is good (${title.length})` },
    { ok: !!p.seoDescription.trim(), warn: true, text: p.seoDescription.trim() ? "Has its own meta description" : "Uses an automatic meta description (write your own to stand out)" },
    { ok: desc.length >= 110 && desc.length <= 160, text: desc.length > 160 ? `Meta description is long (${desc.length}, Google cuts at about 155)` : desc.length < 110 ? `Meta description is short (${desc.length})` : `Meta description length is good (${desc.length})` },
    { ok: words >= 50, text: words >= 50 ? `Product description has ${words} words` : `Product description is thin (${words} words; aim for 50+)` },
    { ok: !!p.image, text: p.image ? "Has a photo" : "Add a photo" },
    { ok: !p.noindex, text: p.noindex ? "Hidden from Google" : "Shown in Google" },
  ];
  const hard = checks.filter((c) => !c.warn);
  const good = checks.filter((c) => c.ok).length;
  const score = Math.round((good / checks.length) * 100);
  const label = hard.some((c) => !c.ok) ? (score >= 60 ? "OK" : "Needs work") : "Good";
  return { score, label, checks };
}

/** Google product data (schema.org) for a product page. */
export function productJsonLd(p: P & { sku: string; slug: string; abv: number | null; origin: string }, site: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    image: p.image ? [p.image.startsWith("/") ? site + p.image : p.image] : undefined,
    description: productDescription(p),
    sku: p.sku || undefined,
    brand: p.brand ? { "@type": "Brand", name: p.brand } : undefined,
    countryOfOrigin: p.origin || undefined,
    offers: {
      "@type": "Offer",
      url: `${site}/p/${p.slug}`,
      priceCurrency: "SGD",
      price: (p.price / 100).toFixed(2),
      availability: p.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: "DRINQ" },
    },
  };
}
