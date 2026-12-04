"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkPassword, hashPassword } from "@/lib/customers";
import { db } from "@/lib/db";
import { AREAS, ROLE_INFO, type Role } from "@/lib/roles";
import { logActivity, requireStaff } from "@/lib/staff";

export type UserFormState = { error?: string };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function saveUser(_: UserFormState, fd: FormData): Promise<UserFormState> {
  const me = await requireStaff("users");
  const id = Number(fd.get("id")) || 0;
  const name = String(fd.get("name") ?? "").trim().slice(0, 80);
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 150);
  const role = String(fd.get("role") ?? "") as Role;
  const password = String(fd.get("password") ?? "");
  const active = fd.get("active") === "on";

  if (!name) return { error: "Enter a name." };
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  if (!(role in AREAS)) return { error: "Choose a role." };
  if ((!id || password) && password.length < 10) return { error: "The password needs at least 10 characters." };
  if (id && id === me.id && (role !== "admin" || !active)) return { error: "You can't take away your own administrator access." };
  const taken = await db.staff.findFirst({ where: { email, NOT: { id } } });
  if (taken) return { error: "Another user already has this email." };

  const data = { name, email, role, active, ...(password ? { passwordHash: await hashPassword(password) } : {}) };
  const before = id ? await db.staff.findUnique({ where: { id } }) : null;
  const saved = id
    ? await db.staff.update({ where: { id }, data })
    : await db.staff.create({ data: { ...data, passwordHash: data.passwordHash! } });

  const what = !id ? `Added user ${name} (${ROLE_INFO[role].label})`
    : [`Edited user ${name}`, before && before.role !== role ? `role → ${ROLE_INFO[role].label}` : "", before && before.active !== active ? (active ? "access turned on" : "access turned off") : "", password ? "new password" : ""].filter(Boolean).join(", ");
  await logActivity(me, what, `/admin/users/${saved.id}`);
  revalidatePath("/admin/users");
  redirect(`/admin/users/${saved.id}?saved=1`);
}

export async function deleteUser(fd: FormData) {
  const me = await requireStaff("users");
  const id = Number(fd.get("id"));
  if (!id || id === me.id) redirect(`/admin/users/${id}?error=self`);
  const u = await db.staff.delete({ where: { id } }).catch(() => null);
  if (u) await logActivity(me, `Deleted user ${u.name} (${u.email})`);
  revalidatePath("/admin/users");
  redirect("/admin/users?deleted=1");
}

export async function saveProfile(_: UserFormState, fd: FormData): Promise<UserFormState & { ok?: boolean }> {
  const me = await requireStaff("any");
  if (me.id === 0) return { error: "The built-in owner login's password is set in the hosting settings (ADMIN_PASSWORD)." };
  const s = await db.staff.findUnique({ where: { id: me.id } });
  if (!s) return { error: "User not found." };
  const name = String(fd.get("name") ?? "").trim().slice(0, 80) || s.name;
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  const data: { name: string; passwordHash?: string } = { name };
  if (next) {
    if (!(await checkPassword(current, s.passwordHash))) return { error: "Your current password is wrong." };
    if (next.length < 10) return { error: "The new password needs at least 10 characters." };
    if (next !== String(fd.get("again") ?? "")) return { error: "The two new passwords don't match." };
    data.passwordHash = await hashPassword(next);
  }
  await db.staff.update({ where: { id: me.id }, data });
  await logActivity({ id: me.id, name }, next ? "Changed own password" : "Edited own profile");
  // A new password signs this browser out too (the old cookie no longer matches): send them to sign in again.
  if (next) redirect("/admin/login");
  revalidatePath("/admin", "layout");
  return { ok: true };
}
