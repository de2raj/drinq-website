"use server";
import { revalidatePath } from "next/cache";
import { categoryGroups, slugify, toCents } from "@/lib/admin-products";
import { getSections } from "@/lib/categories";
import { everyProduct, invalidateCatalogue } from "@/lib/catalogue";
import { parseCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { logActivity, requireStaff } from "@/lib/staff";

export type ImportResult = { done?: boolean; checkOnly?: boolean; updated?: number; added?: number; unchanged?: number; problems?: string[]; changes?: string[]; error?: string };

const yes = (s: string) => /^(y|yes|true|1|on)$/i.test(s.trim());
const no = (s: string) => /^(n|no|false|0|off)$/i.test(s.trim());

/**
 * Products CSV → updates. Rows are matched by id, else SKU. Only columns present in the file are changed;
 * empty cells are left alone. With "add new" ticked, rows that match nothing (and have a name and price) become new products.
 */
export async function importProducts(_: ImportResult, fd: FormData): Promise<ImportResult> {
  const KNOWN = new Set(categoryGroups(await getSections(true)).flatMap((g) => g.items.map((i) => i.value).filter(Boolean)));
  const me = await requireStaff("products");
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a CSV file." };
  if (file.size > 5 * 1024 * 1024) return { error: "That file is over 5 MB." };
  const rows = parseCsv(await file.text());
  if (!rows.length) return { error: "The file has no rows under the headings." };
  if (!("id" in rows[0]) && !("sku" in rows[0])) return { error: 'The first row needs an "id" or "sku" column, so we know which product each row is. Export the products first to get the right layout.' };
  const checkOnly = fd.get("checkOnly") === "on";
  const addNew = fd.get("addNew") === "on";

  const all = await everyProduct();
  const byId = new Map(all.map((p) => [p.id, p]));
  const bySku = new Map(all.filter((p) => p.sku).map((p) => [p.sku.toLowerCase(), p]));
  const problems: string[] = [], changes: string[] = [];
  let updated = 0, added = 0, unchanged = 0;

  for (const [i, r] of rows.slice(0, 5000).entries()) {
    const line = i + 2;
    const p = (r.id && byId.get(r.id)) || (r.sku && bySku.get(r.sku.toLowerCase())) || null;
    const data: Record<string, unknown> = {};
    const diff: string[] = [];
    const money = (key: string, field: "price" | "was", label: string) => {
      if (!(key in r) || r[key] === "") return;
      const c = toCents(r[key]);
      if (c === null || Number.isNaN(c)) { problems.push(`Row ${line}: "${r[key]}" isn't a price (${label}).`); return; }
      if (!p || p[field] !== c) { data[field] = c; diff.push(`${label} ${(c / 100).toFixed(2)}`); }
    };
    money("price", "price", "price");
    money("usual_price", "was", "usual price");
    for (const [key, field, on, off] of [["in_stock", "inStock", "in stock", "sold out"], ["shown", "active", "shown", "hidden"]] as const) {
      if (!(key in r) || r[key] === "") continue;
      const v = yes(r[key]) ? true : no(r[key]) ? false : null;
      if (v === null) { problems.push(`Row ${line}: ${key} should be yes or no.`); continue; }
      if (!p || p[field] !== v) { data[field] = v; diff.push(v ? on : off); }
    }
    for (const [key, field] of [["name", "name"], ["brand", "brand"], ["size", "size"], ["sku", "sku"], ["origin", "origin"]] as const) {
      if (!(key in r) || r[key] === "" || (key === "sku" && !r.id)) continue;
      if (!p || p[field] !== r[key]) { data[field] = r[key].slice(0, 200); diff.push(`${key} "${r[key].slice(0, 40)}"`); }
    }
    if ("categories" in r && r.categories) {
      const cats = r.categories.split(/[|;]/).map((c) => c.trim()).filter(Boolean);
      const bad = cats.filter((c) => !KNOWN.has(c));
      if (bad.length) problems.push(`Row ${line}: unknown categor${bad.length > 1 ? "ies" : "y"} ${bad.join(", ")}.`);
      else if (!p || p.categories.join("|") !== cats.join("|")) { data.categories = cats.join("|"); diff.push("categories"); }
    }
    // A sale price higher than the usual price makes no sense: keep usual ≥ price.
    const price = (data.price as number | undefined) ?? p?.price ?? 0;
    if (data.was !== undefined && (data.was as number) < price) data.was = price;
    if (data.price !== undefined && data.was === undefined && p && p.was < price) data.was = price;

    if (!p) {
      if (!addNew) { problems.push(`Row ${line}: no product with ${r.id ? `id ${r.id}` : `SKU ${r.sku}`} (tick "Add new products" to create it).`); continue; }
      if (!r.name || data.price === undefined) { problems.push(`Row ${line}: a new product needs a name and a price.`); continue; }
      added++;
      changes.push(`New: ${r.name}`);
      if (!checkOnly) {
        let slug = slugify(`${r.name} ${r.size ?? ""}`);
        for (let n = 2; await db.product.findUnique({ where: { slug } }); n++) slug = `${slugify(`${r.name} ${r.size ?? ""}`)}-${n}`;
        const last = await db.product.aggregate({ _max: { rank: true } });
        await db.product.create({ data: { slug, rank: (last._max.rank ?? 0) + 1, name: r.name, price: data.price as number, was: (data.was as number) ?? (data.price as number), sku: r.sku ?? "", brand: r.brand ?? "", size: r.size ?? "", categories: (data.categories as string) ?? "", inStock: (data.inStock as boolean) ?? true, active: (data.active as boolean) ?? false } });
      }
      continue;
    }
    if (!diff.length) { unchanged++; continue; }
    updated++;
    if (changes.length < 200) changes.push(`${p.name}: ${diff.join(", ")}`);
    if (!checkOnly) await db.product.update({ where: { id: p.id }, data });
  }
  if (!checkOnly && (updated || added)) {
    invalidateCatalogue();
    revalidatePath("/", "layout");
    await logActivity(me, `Imported products CSV: ${updated} updated, ${added} added`, "/admin/products");
  }
  return { done: true, checkOnly, updated, added, unchanged, problems: problems.slice(0, 100), changes };
}
