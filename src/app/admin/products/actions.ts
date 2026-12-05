"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSections } from "@/lib/categories";
import { PRODUCT_FILTERS, productTests, searchProducts, slugify, toCents, type ProductFilter } from "@/lib/admin-products";
import { everyProduct, invalidateCatalogue } from "@/lib/catalogue";
import { isErpSku } from "@/lib/erp-skus";
import { db } from "@/lib/db";
import { logActivity, requireStaff } from "@/lib/staff";

/** Every admin change: clear the product cache so the shop shows it at once. */
function refresh() {
  invalidateCatalogue();
  revalidatePath("/", "layout");
}

/** One-row quick edit on the Products list: price, sale price, in stock, shown. */
export async function quickSave(fd: FormData) {
  const me = await requireStaff("products");
  const id = String(fd.get("id") ?? "");
  const price = toCents(fd.get("price"));
  const was = toCents(fd.get("was"));
  if (!id || price === null || Number.isNaN(price) || price < 0) return;
  const before = await db.product.findUnique({ where: { id }, select: { name: true, price: true, was: true, inStock: true, active: true } });
  const p = await db.product.update({
    where: { id },
    data: {
      price,
      was: was && !Number.isNaN(was) && was > price ? was : price,
      inStock: fd.get("inStock") === "on",
      active: fd.get("active") === "on",
    },
  });
  if (before) {
    const changes = [
      before.price !== p.price && `price ${(before.price / 100).toFixed(2)} → ${(p.price / 100).toFixed(2)}`,
      before.was !== p.was && "usual price",
      before.inStock !== p.inStock && (p.inStock ? "in stock" : "sold out"),
      before.active !== p.active && (p.active ? "shown" : "hidden"),
    ].filter(Boolean);
    if (changes.length) await logActivity(me, `Product ${before.name}: ${changes.join(", ")}`, `/admin/products/${id}`);
  }
  refresh();
}

export type ProductFormState = {
  ok?: boolean;
  errors: Partial<Record<"name" | "price" | "was" | "categories" | "photo" | "abv" | "form", string>>;
  values?: Record<string, string | string[] | boolean>;
};

const MAX_PHOTO = 4 * 1024 * 1024;

/** Full edit / add form. Keeps everything typed on errors. */
export async function saveProduct(_prev: ProductFormState, fd: FormData): Promise<ProductFormState> {
  const me = await requireStaff("products");
  const id = String(fd.get("id") ?? "");
  const name = String(fd.get("name") ?? "").trim().slice(0, 200);
  const brand = String(fd.get("brand") ?? "").trim().slice(0, 100);
  const size = String(fd.get("size") ?? "").trim().slice(0, 50);
  const sku = String(fd.get("sku") ?? "").trim().slice(0, 50);
  const description = String(fd.get("description") ?? "").trim().slice(0, 5000);
  const tastingNotes = String(fd.get("tastingNotes") ?? "").trim().slice(0, 2000);
  const origin = String(fd.get("origin") ?? "").trim().slice(0, 80);
  const abvText = String(fd.get("abv") ?? "").trim().replace("%", "");
  const abv = abvText === "" ? null : Number(abvText);
  const giftBox = fd.get("giftBox") === "on";
  const seoTitle = String(fd.get("seoTitle") ?? "").trim().slice(0, 120);
  const seoDescription = String(fd.get("seoDescription") ?? "").trim().slice(0, 320);
  const focusKeyword = String(fd.get("focusKeyword") ?? "").trim().slice(0, 80);
  const noindex = fd.get("noindex") === "on";
  const categories = fd.getAll("categories").map(String).filter(Boolean);
  const inStock = fd.get("inStock") === "on";
  const active = fd.get("active") === "on";
  const price = toCents(fd.get("price"));
  const was = toCents(fd.get("was"));
  const photo = fd.get("photo");
  const returnTo = String(fd.get("returnTo") ?? "/admin/products");

  const errors: ProductFormState["errors"] = {};
  if (!name) errors.name = "Please enter the product name.";
  if (price === null || Number.isNaN(price) || price < 0) errors.price = "Please enter a price, e.g. 56 or 56.90 (0 for a free item).";
  if (was !== null && (Number.isNaN(was) || (price && was < price))) errors.was = "The usual price must be blank or more than the selling price.";
  if (abv !== null && !(abv >= 0 && abv <= 100)) errors.abv = "Alcohol % must be a number from 0 to 100.";
  if (!categories.length) errors.categories = "Tick at least one category, so the product shows in the menu.";
  const file = photo instanceof File && photo.size > 0 ? photo : null;
  if (file && (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_PHOTO)) errors.photo = "Photos must be JPG, PNG or WebP, under 4 MB.";

  if (Object.keys(errors).length) {
    return {
      errors,
      values: {
        name, brand, size, sku, categories, inStock, active,
        price: String(fd.get("price") ?? ""), was: String(fd.get("was") ?? ""),
        description, tastingNotes, origin, abv: abvText, giftBox, seoTitle, seoDescription, focusKeyword, noindex,
      },
    };
  }

  let image: string | undefined;
  if (file) {
    const img = await db.productImage.create({ data: { type: file.type, data: Buffer.from(await file.arrayBuffer()) } });
    image = `/img/${img.id}`;
  }

  const data = {
    name, brand, size, sku, inStock, active, description, tastingNotes, origin, abv, giftBox, seoTitle, seoDescription, focusKeyword, noindex,
    price: price!, was: was && was > price! ? was : price!,
    categories: categories.join("|"),
    ...(image ? { image, thumb: image } : {}),
  };

  try {
    if (id) {
      await db.product.update({ where: { id }, data });
      await logActivity(me, `Edited product ${name}`, `/admin/products/${id}`);
    } else {
      let slug = slugify(`${name} ${size}`);
      for (let n = 2; await db.product.findUnique({ where: { slug } }); n++) slug = `${slugify(`${name} ${size}`)}-${n}`;
      const last = await db.product.aggregate({ _max: { rank: true } });
      const made = await db.product.create({ data: { ...data, slug, rank: (last._max.rank ?? 0) + 1 } });
      await logActivity(me, `Added product ${name}`, `/admin/products/${made.id}`);
    }
  } catch (e) {
    console.error("Product save failed", e);
    return { errors: { form: "Couldn't save. Please try again." }, values: { name, brand, size, sku, categories, inStock, active, price: String(fd.get("price") ?? ""), was: String(fd.get("was") ?? "") } };
  }
  refresh();
  redirect(returnTo.startsWith("/admin/products") ? returnTo : "/admin/products");
}

const LABEL: Record<string, string> = {
  instock: "marked in stock", soldout: "marked sold out", show: "shown", hide: "hidden", sale: "put on sale",
  endsale: "taken off sale", price: "price changed", addcat: "added to", removecat: "removed from",
};

/** Products list → bulk action, on the ticked products or on every product matching the search. */
export async function bulkEdit(fd: FormData) {
  const me = await requireStaff("products");
  const action = String(fd.get("action") ?? "");
  const back = String(fd.get("back") ?? "/admin/products");
  const go = (msg: string) => { refresh(); redirect(`${back.startsWith("/admin/products") ? back : "/admin/products"}${back.includes("?") ? "&" : "?"}bulk=${encodeURIComponent(msg)}`); };
  if (!LABEL[action]) go("Choose a bulk action.");

  const all = await everyProduct();
  let list = all;
  if (fd.get("scope") === "all") {
    const f = String(fd.get("f") ?? "all") as ProductFilter;
    const test = productTests(isErpSku)[PRODUCT_FILTERS.some(([k]) => k === f) ? f : "all"];
    list = searchProducts(all, String(fd.get("q") ?? ""), String(fd.get("sec") ?? ""), await getSections(true)).filter(test);
  } else {
    const ids = new Set(fd.getAll("ids").map(String));
    list = all.filter((p) => ids.has(p.id));
  }
  if (!list.length) go("No products were ticked.");

  const pct = Number(String(fd.get("pct") ?? "").replace("%", ""));
  const cat = String(fd.get("cat") ?? "");
  if ((action === "sale" && !(pct > 0 && pct < 100)) || (action === "price" && !(pct > -100 && pct <= 500 && pct !== 0))) go("Enter a sensible percentage.");
  if ((action === "addcat" || action === "removecat") && !cat) go("Choose a category.");

  let changed = 0;
  for (const p of list) {
    const regular = Math.max(p.price, p.was);
    const data: Record<string, unknown> =
      action === "instock" ? { inStock: true } : action === "soldout" ? { inStock: false }
      : action === "show" ? { active: true } : action === "hide" ? { active: false }
      : action === "sale" ? { was: regular, price: Math.round(regular * (1 - pct / 100)) }
      : action === "endsale" ? (p.was > p.price ? { price: p.was, was: p.was } : {})
      : action === "price" ? (() => { const price = Math.max(0, Math.round(p.price * (1 + pct / 100))); return { price, was: p.was > p.price ? Math.max(price, Math.round(p.was * (1 + pct / 100))) : price }; })()
      : action === "addcat" ? (p.categories.includes(cat) ? {} : { categories: [...p.categories, cat].join("|") })
      : (p.categories.includes(cat) ? { categories: p.categories.filter((c) => c !== cat).join("|") } : {});
    if (!Object.keys(data).length) continue;
    await db.product.update({ where: { id: p.id }, data });
    changed++;
  }
  const what = action === "addcat" || action === "removecat" ? `${LABEL[action]} ${cat}` : action === "sale" ? `put on sale (${pct}% off)` : action === "price" ? `price changed by ${pct > 0 ? "+" : ""}${pct}%` : LABEL[action];
  await logActivity(me, `Bulk edit: ${changed} product${changed === 1 ? "" : "s"} ${what}`, "/admin/products");
  go(`${changed} product${changed === 1 ? "" : "s"} ${what}.`);
}
