"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { STATUS, statusLabel } from "@/lib/order-status";
import { setStatus } from "@/lib/orders";
import { saveStaffOrder, type StaffOrderInput, type StaffOrderResult } from "@/lib/staff-orders";
import { logActivity, requireStaff } from "@/lib/staff";

const orderNo = async (id: number) => (await db.order.findUnique({ where: { id }, select: { number: true } }))?.number ?? `#${id}`;

export async function changeStatus(fd: FormData) {
  const me = await requireStaff("orders");
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  const note = String(fd.get("note") ?? "").trim().slice(0, 500);
  if (!id || !(status in STATUS)) return;
  await setStatus(id, status, note);
  await logActivity(me, `Order ${await orderNo(id)} → ${statusLabel(status)}${note ? ` (${note.slice(0, 80)})` : ""}`, `/admin/orders/${id}`);
  revalidatePath("/admin", "layout");
}

export async function saveNote(fd: FormData) {
  const me = await requireStaff("orders");
  const id = Number(fd.get("id"));
  if (!id) return;
  await db.order.update({ where: { id }, data: { adminNote: String(fd.get("adminNote") ?? "").slice(0, 2000) } });
  await logActivity(me, `Order ${await orderNo(id)}: edited staff note`, `/admin/orders/${id}`);
  revalidatePath(`/admin/orders/${id}`);
}

export async function saveOrder(input: StaffOrderInput): Promise<StaffOrderResult> {
  const me = await requireStaff("orders");
  const r = await saveStaffOrder(input);
  if (r.ok) {
    await logActivity(me, `${input.id ? "Edited" : "Created"} order ${await orderNo(r.id)}`, `/admin/orders/${r.id}`);
    revalidatePath("/admin", "layout");
  }
  return r;
}
