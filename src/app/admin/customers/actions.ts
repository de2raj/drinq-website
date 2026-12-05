"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ACCOUNT_STATUSES, isStatus } from "@/lib/account-status";
import { hashPassword, normEmail, normPhone } from "@/lib/customers";
import { db } from "@/lib/db";
import { adjustPoints } from "@/lib/loyalty";
import { logActivity, requireStaff } from "@/lib/staff";

const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const back = (id: number, msg: string) => { revalidatePath("/admin", "layout"); redirect(`/admin/customers/${id}?saved=${msg}`); };

const who = async (id: number) => { const c = await db.customer.findUnique({ where: { id }, select: { name: true, email: true, phone: true } }); return c?.name || c?.email || c?.phone || `#${id}`; };

export async function saveCustomer(fd: FormData) {
  const me = await requireStaff("customers");
  const id = Number(fd.get("id"));
  if (!id) return;
  const email = normEmail(str(fd, "email"));
  const taken = email ? await db.customer.findFirst({ where: { email, id: { not: id } }, select: { id: true } }) : null;
  if (taken) redirect(`/admin/customers/${id}?error=email`);
  await db.customer.update({
    where: { id },
    data: {
      name: str(fd, "name", 100), email: email || null, phone: normPhone(str(fd, "phone", 30)),
      address: str(fd, "address"), unit: str(fd, "unit", 40), postal: str(fd, "postal", 10),
      birthday: /^\d{4}-\d{2}-\d{2}$/.test(str(fd, "birthday", 10)) ? str(fd, "birthday", 10) : "",
      tags: str(fd, "tags", 300).split(",").map((t) => t.trim()).filter(Boolean).join("|"),
      marketing: fd.get("marketing") === "on",
      notes: String(fd.get("notes") ?? "").slice(0, 5000),
    },
  });
  await logActivity(me, `Edited customer ${await who(id)}`, `/admin/customers/${id}`);
  back(id, "details");
}

export async function changePoints(fd: FormData) {
  const me = await requireStaff("customers");
  const id = Number(fd.get("id"));
  const n = Math.trunc(Number(fd.get("points")));
  if (!id || !n || Math.abs(n) > 100000) return;
  const change = fd.get("dir") === "remove" ? -Math.abs(n) : Math.abs(n);
  await adjustPoints(id, change, str(fd, "reason", 150), me.name);
  await logActivity(me, `${change > 0 ? "Gave" : "Took"} ${Math.abs(change)} points ${change > 0 ? "to" : "from"} ${await who(id)}`, `/admin/customers/${id}`);
  back(id, "points");
}

export async function setPassword(fd: FormData) {
  const me = await requireStaff("customers");
  const id = Number(fd.get("id"));
  const pw = String(fd.get("password") ?? "");
  if (!id || pw.length < 8) redirect(`/admin/customers/${id}?error=password`);
  await db.customer.update({ where: { id }, data: { passwordHash: await hashPassword(pw) } });
  await logActivity(me, `Set a new password for customer ${await who(id)}`, `/admin/customers/${id}`);
  back(id, "password");
}

export async function setAccountStatus(fd: FormData) {
  const me = await requireStaff("customers");
  const id = Number(fd.get("id"));
  const status = String(fd.get("status") ?? "");
  if (!id || !isStatus(status)) return;
  const reason = str(fd, "reason", 300);
  if (status !== "active" && !reason) redirect(`/admin/customers/${id}?error=reason`);
  await db.customer.update({
    where: { id },
    data: { status, statusReason: status === "active" ? "" : reason, statusBy: me.name, statusAt: new Date() },
  });
  await logActivity(me, `Set customer ${await who(id)} to ${ACCOUNT_STATUSES[status].label}${reason && status !== "active" ? `: ${reason}` : ""}`, `/admin/customers/${id}`);
  back(id, "status");
}
