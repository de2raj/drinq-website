"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSetting, saveSetting, type MenuLink, type Menus } from "@/lib/settings";
import { logActivity, requireStaff } from "@/lib/staff";

const clean = (v: unknown): MenuLink[] =>
  (Array.isArray(v) ? v : []).map((l) => ({ label: String(l?.label ?? "").trim().slice(0, 60), href: String(l?.href ?? "").trim().slice(0, 300) }))
    .filter((l) => l.label && (l.href.startsWith("/") || /^https?:\/\//.test(l.href) || l.href.startsWith("mailto:"))).slice(0, 20);

export async function saveMenus(fd: FormData) {
  const me = await requireStaff("content");
  const current = await getSetting("menus");
  let raw: Partial<Menus> = {};
  try { raw = JSON.parse(String(fd.get("menus") ?? "{}")); } catch {}
  await saveSetting("menus", { footerShop: clean(raw.footerShop ?? current.footerShop), footerHelp: clean(raw.footerHelp ?? current.footerHelp), phoneMenu: clean(raw.phoneMenu ?? current.phoneMenu) });
  await logActivity(me, "Changed the menus", "/admin/menus");
  revalidatePath("/", "layout");
  redirect("/admin/menus?saved=1");
}
