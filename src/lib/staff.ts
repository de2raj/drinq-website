import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkPassword, memberSecret } from "./customers";
import { db } from "./db";
import { AREAS, can, type Area, type Role } from "./roles";

export const STAFF_COOKIE = "dq_staff";
const MAX_AGE = 60 * 60 * 12; // 12 hours, then sign in again

/** The person signed in to admin. id 0 = the built-in owner login (user "admin", password ADMIN_PASSWORD). */
export type Me = { id: number; name: string; email: string; role: Role };

const ownerHash = () => createHash("sha256").update(`owner:${process.env.ADMIN_PASSWORD ?? ""}`).digest("hex");
// The password hash is part of the signature, so a new password (or a new ADMIN_PASSWORD) signs that person out everywhere.
const sign = async (id: number, at: number, pwHash: string) =>
  createHmac("sha256", await memberSecret()).update(`staff.${id}.${at}.${pwHash.slice(-16)}`).digest("base64url");

const sameText = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 60);
}

/** Write a line to the activity log. Never stops the action it records. */
export async function logActivity(me: Pick<Me, "id" | "name"> | null, action: string, href = "") {
  await db.activityLog.create({
    data: { staffId: me?.id ?? 0, staffName: me?.name ?? "", action: action.slice(0, 300), href: href.slice(0, 200), ip: await clientIp() },
  }).catch(() => {});
}

const FAILED = "Failed sign-in";
async function tooManyTries(email: string) {
  const since = new Date(Date.now() - 15 * 60 * 1000);
  const n = await db.activityLog.count({ where: { action: `${FAILED}: ${email}`, createdAt: { gte: since } } }).catch(() => 0);
  return n >= 5;
}

/** Check an email (or "admin") + password. Returns the person, or an error message. */
export async function staffSignIn(emailIn: string, pw: string): Promise<{ me: Me } | { error: string }> {
  const email = emailIn.trim().toLowerCase().slice(0, 150);
  if (!email || !pw) return { error: "Enter your email and password." };
  if (await tooManyTries(email)) return { error: "Too many wrong tries. Wait 15 minutes and try again." };

  let me: Me | null = null, pwHash = "";
  const owner = process.env.ADMIN_PASSWORD;
  if (email === "admin") {
    if (owner && sameText(createHash("sha256").update(pw).digest("hex"), createHash("sha256").update(owner).digest("hex"))) {
      me = { id: 0, name: "Owner", email: "admin", role: "admin" };
      pwHash = ownerHash();
    }
  } else {
    const s = await db.staff.findUnique({ where: { email } });
    if (s?.active && (await checkPassword(pw, s.passwordHash))) {
      me = { id: s.id, name: s.name, email: s.email, role: s.role as Role };
      pwHash = s.passwordHash;
      await db.staff.update({ where: { id: s.id }, data: { lastLoginAt: new Date() } });
    }
  }
  if (!me) {
    await logActivity(null, `${FAILED}: ${email}`);
    return { error: "Wrong email or password." };
  }
  const at = Math.floor(Date.now() / 1000);
  (await cookies()).set(STAFF_COOKIE, `${me.id}.${at}.${await sign(me.id, at, pwHash)}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE,
  });
  await logActivity(me, "Signed in");
  return { me };
}

export async function staffSignOut() {
  (await cookies()).delete(STAFF_COOKIE);
}

/** The person signed in to admin, or null. Checked against the database every time, so removing someone works at once. */
export async function currentStaff(): Promise<Me | null> {
  const raw = (await cookies()).get(STAFF_COOKIE)?.value;
  const m = raw?.match(/^(\d+)\.(\d+)\.([\w-]+)$/);
  if (!m) return null;
  const id = Number(m[1]), at = Number(m[2]);
  if (Date.now() / 1000 - at > MAX_AGE) return null;
  if (id === 0) {
    if (!process.env.ADMIN_PASSWORD) return null;
    return sameText(await sign(0, at, ownerHash()), m[3]) ? { id: 0, name: "Owner", email: "admin", role: "admin" } : null;
  }
  const s = await db.staff.findUnique({ where: { id } }).catch(() => null);
  if (!s?.active || !(s.role in AREAS)) return null;
  return sameText(await sign(id, at, s.passwordHash), m[3]) ? { id: s.id, name: s.name, email: s.email, role: s.role as Role } : null;
}

/** For server actions: the signed-in person, who must be allowed into this area. */
export async function requireStaff(area: Area | "any"): Promise<Me> {
  const me = await currentStaff();
  if (!me) redirect("/admin/login");
  if (area !== "any" && !can(me.role, area)) throw new Error("You don't have access to this.");
  return me;
}
