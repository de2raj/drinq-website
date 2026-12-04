"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { normalisePath } from "@/lib/redirects";
import { getSetting, saveSetting } from "@/lib/settings";
import { logActivity, requireStaff } from "@/lib/staff";

const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);
const back = (part: string, msg = "saved") => { revalidatePath("/", "layout"); redirect(`/admin/seo?${msg}=${part}#${part}`); };

export async function saveSite(fd: FormData) {
  const me = await requireStaff("seo");
  const seo = await getSetting("seo");
  await saveSetting("seo", {
    ...seo,
    titleSuffix: str(fd, "titleSuffix", 40),
    homeTitle: str(fd, "homeTitle", 120) || seo.homeTitle,
    homeDescription: str(fd, "homeDescription", 320) || seo.homeDescription,
    shareImage: str(fd, "shareImage", 400),
    // Accept the whole meta tag Google gives, or just its content.
    googleVerification: (str(fd, "googleVerification", 300).match(/content="([^"]+)"/)?.[1] ?? str(fd, "googleVerification", 200)).replace(/[^\w-]/g, ""),
  });
  await logActivity(me, "Changed SEO site settings", "/admin/seo#site");
  back("site");
}

export async function savePages(fd: FormData) {
  const me = await requireStaff("seo");
  const seo = await getSetting("seo");
  const pages = { ...seo.pages };
  for (const path of fd.getAll("path").map(String)) {
    const title = str(fd, `${path}.title`, 120), description = str(fd, `${path}.description`, 320), noindex = fd.get(`${path}.noindex`) === "on";
    if (title || description || noindex) pages[path] = { title, description, noindex };
    else delete pages[path];
  }
  await saveSetting("seo", { ...seo, pages });
  await logActivity(me, "Changed SEO for categories & pages", "/admin/seo#pages");
  back("pages");
}

export async function addRedirect(fd: FormData) {
  const me = await requireStaff("seo");
  const from = normalisePath(str(fd, "from", 300).replace(/^https?:\/\/[^/]+/i, ""));
  const to = str(fd, "to", 400).replace(/^https?:\/\/(www\.)?drinq\.sg/i, "") || "/";
  if (!from.startsWith("/") || from === "/" || (!to.startsWith("/") && !/^https?:\/\//.test(to))) back("redirects", "error");
  await db.redirect.upsert({ where: { from }, create: { from, to }, update: { to } });
  await logActivity(me, `Redirect ${from} → ${to}`, "/admin/seo#redirects");
  back("redirects");
}

export async function deleteRedirect(fd: FormData) {
  const me = await requireStaff("seo");
  const id = Number(fd.get("id"));
  const r = id ? await db.redirect.delete({ where: { id } }).catch(() => null) : null;
  if (r) await logActivity(me, `Deleted redirect ${r.from}`, "/admin/seo#redirects");
  back("redirects");
}

export async function runAutoFill() {
  const me = await requireStaff("seo");
  const { autoFillSeo } = await import("@/lib/seo-autofill");
  const r = await autoFillSeo();
  await logActivity(me, `Ran SEO auto-fill (${r.filled} products, ${r.expanded} descriptions extended)`, "/admin/seo");
  revalidatePath("/", "layout");
  redirect(`/admin/seo?filled=${r.filled}&expanded=${r.expanded}#overview`);
}
