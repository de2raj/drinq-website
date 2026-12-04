import "server-only";
import { permanentRedirect } from "next/navigation";
import { productBySlug } from "./catalogue";
import { db } from "./db";

const norm = (p: string) => (decodeURI(p).replace(/\/+$/, "") || "/").toLowerCase();

/**
 * Before showing "Not found": send old addresses on (301), so visitors and Google land on the right page.
 * Redirects come from Admin → SEO → Redirects; old WooCommerce product links (/product/<slug>) work automatically.
 */
export async function redirectIfMoved(path: string) {
  const from = norm(path);
  const r = await db.redirect.findUnique({ where: { from } }).catch(() => null);
  if (r && norm(r.to) !== from) {
    await db.redirect.update({ where: { id: r.id }, data: { hits: { increment: 1 } } }).catch(() => {});
    permanentRedirect(r.to);
  }
  const woo = from.match(/^\/product\/([^/]+)$/);
  if (woo && (await productBySlug(woo[1]))) permanentRedirect(`/p/${woo[1]}`);
}
export { norm as normalisePath };
