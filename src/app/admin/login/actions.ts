"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { areaOf, can } from "@/lib/roles";
import { currentStaff, logActivity, staffSignIn, staffSignOut } from "@/lib/staff";
import { TEST_COOKIE, testToken } from "@/lib/test-site";

export type LoginState = { error?: string; email?: string };

/** Only addresses inside admin, never "//other.site". */
const inAdmin = (n: unknown) => {
  const s = typeof n === "string" ? n : "";
  return /^\/admin(\/|$|\?)/.test(s) && !s.startsWith("/admin/login") ? s : "/admin";
};

export async function signInAction(_: LoginState, fd: FormData): Promise<LoginState> {
  const email = String(fd.get("email") ?? "");
  const r = await staffSignIn(email, String(fd.get("password") ?? ""));
  if ("error" in r) {
    await new Promise((res) => setTimeout(res, 600)); // slow down guessing
    return { error: r.error, email };
  }
  // On the test site, staff can open the shop too ("View shop") without the tester password.
  const staging = process.env.STAGING_PASSWORD?.trim();
  if (staging) {
    (await cookies()).set(TEST_COOKIE, await testToken(staging), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30,
    });
  }
  // Back to the page they wanted, if their role can open it; otherwise the dashboard.
  const next = inAdmin(fd.get("next"));
  const area = areaOf(next.split("?")[0]);
  redirect(!area || can(r.me.role, area) ? next : "/admin");
}

export async function signOutAction() {
  const me = await currentStaff();
  if (me) await logActivity(me, "Signed out");
  await staffSignOut();
  redirect("/admin/login");
}
