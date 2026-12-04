import "server-only";
import { marked } from "marked";
import { SHOP } from "./config";
import { db } from "./db";

export type PostType = "page" | "post";

/** Markdown → HTML. Written by staff only, but scripts and inline event handlers are still removed. */
export function renderMarkdown(md: string) {
  const html = marked.parse(md ?? "", { async: false, gfm: true, breaks: false }) as string;
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*"\s*javascript:[^"]*"/gi, '$1="#"');
}

export const publishedPage = (slug: string) =>
  db.post.findFirst({ where: { type: "page", slug, status: "published" } }).catch(() => null);
export const publishedPost = (slug: string) =>
  db.post.findFirst({ where: { type: "post", slug, status: "published" } }).catch(() => null);
export const publishedPosts = () =>
  db.post.findMany({ where: { type: "post", status: "published" }, orderBy: { publishedAt: "desc" } }).catch(() => []);

export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 80) || "page";

/** Pages that used to be built into the site, created once as editable pages with the same wording. */
const STARTER: { slug: string; title: string; content: string; seoDescription: string }[] = [
  {
    slug: "terms", title: "Terms", seoDescription: "The terms for buying from DRINQ, including age requirements and delivery.",
    content: `**Draft — to be reviewed before launch.**

## Who we are
This shop is run by ${SHOP.company} (UEN ${SHOP.uen}), Singapore.

## Age
You must be 18 or over to buy alcohol. We check ID on delivery and may cancel and refund an order if no one aged 18 or over can receive it.

## Prices and payment
Prices are in Singapore dollars. Your order is confirmed once payment is received.

## Delivery
Deliveries are made in the slot you choose. Liquor is not sold or delivered between 10.30pm and 7am.

## Returns
If an item arrives damaged or wrong, tell us within 24 hours and we will replace or refund it.`,
  },
  {
    slug: "privacy", title: "Privacy", seoDescription: "How DRINQ collects, uses and protects your personal data.",
    content: `**Draft — to be reviewed before launch.**

${SHOP.company} collects your name, contact details and address only to process and deliver your order, in line with Singapore's PDPA.

Card payments are handled by our payment provider; we never see or store your card number.

To ask about or remove your data, contact us on Telegram.`,
  },
  {
    slug: "contact", title: "Contact us", seoDescription: "Contact DRINQ on Telegram for orders, events and anything not on the site.",
    content: `The fastest way to reach us is Telegram. Include your order number if it's about an order.

[Message us on Telegram →](${SHOP.telegramUrl})

## Company
${SHOP.company}
UEN ${SHOP.uen}
Singapore`,
  },
];

export async function seedStarterPages() {
  let made = 0;
  for (const p of STARTER) {
    const exists = await db.post.findUnique({ where: { type_slug: { type: "page", slug: p.slug } } });
    if (exists) continue;
    await db.post.create({ data: { type: "page", slug: p.slug, title: p.title, content: p.content, seoDescription: p.seoDescription, status: "published", publishedAt: new Date() } });
    made++;
  }
  return made;
}
