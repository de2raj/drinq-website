"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saveSetting, type SearchSettings } from "@/lib/settings";
import { logActivity, requireStaff } from "@/lib/staff";

const texts = (v: unknown, max: number, len: number) =>
  [...new Set((Array.isArray(v) ? v : []).map((x) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, len)).filter(Boolean))].slice(0, max);
// A logo is one of our own uploads (/img/…) or a full https link.
const logo = (v: unknown) => { const s = String(v ?? "").trim().slice(0, 300); return /^\/img\/[\w-]+$/.test(s) || /^https:\/\/\S+$/.test(s) ? s : ""; };

export async function saveSearch(fd: FormData) {
  const me = await requireStaff("products");
  let raw: Partial<SearchSettings> = {};
  try { raw = JSON.parse(String(fd.get("search") ?? "{}")); } catch {}
  const brands = (Array.isArray(raw.brands) ? raw.brands : []).map((b) => ({ name: String(b?.name ?? "").trim().slice(0, 80), logo: logo(b?.logo) }))
    .filter((b, i, all) => b.name && all.findIndex((x) => x.name.toLowerCase() === b.name.toLowerCase()) === i).slice(0, 9);
  await saveSetting("search", {
    popular: texts(raw.popular, 8, 60),
    cats: texts(raw.cats, 12, 200).filter((k) => /^\/[a-z0-9-/]+$/.test(k) || k.startsWith("country:")),
    brands,
    featured: texts(raw.featured, 9, 200),
  });
  await logActivity(me, "Changed the search panel", "/admin/search");
  revalidatePath("/api/search");
  redirect("/admin/search?saved=1");
}
