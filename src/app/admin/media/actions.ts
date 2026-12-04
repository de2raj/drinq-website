"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { logActivity, requireStaff } from "@/lib/staff";

export async function saveAlt(fd: FormData) {
  await requireStaff("content");
  const id = Number(fd.get("id"));
  if (id) await db.media.update({ where: { id }, data: { alt: String(fd.get("alt") ?? "").trim().slice(0, 200) } }).catch(() => {});
  revalidatePath("/admin/media");
}

export async function deleteMedia(fd: FormData) {
  const me = await requireStaff("content");
  const id = Number(fd.get("id"));
  const m = id ? await db.media.findUnique({ where: { id } }) : null;
  if (!m) return;
  await db.media.delete({ where: { id } });
  await db.productImage.delete({ where: { id: m.imageId } }).catch(() => {});
  await logActivity(me, `Deleted picture ${m.name}`, "/admin/media");
  revalidatePath("/admin/media");
}
