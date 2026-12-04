import { NextResponse, type NextRequest } from "next/server";
import { comingSoonPage, isComingSoon } from "@/lib/coming-soon";
import { SHOP } from "@/lib/config";
import { loginPage, TEST_COOKIE, testToken } from "@/lib/test-site";

const STAFF_COOKIE = "dq_staff";

/**
 * Locks:
 *  - /admin: staff sign in at /admin/login (Admin → Users accounts, or "admin" + ADMIN_PASSWORD).
 *    Here we only send people without a staff cookie to the sign-in page; the cookie itself, and what
 *    each role may open, is checked by the admin layout and by every admin action.
 *  - Whole site while STAGING_PASSWORD is set (test site): a password page (status 200, so hosting
 *    health checks pass) that sets a cookie. Signing in to admin sets that cookie too.
 * Never locked: Stripe's webhook, /api/health, the password form itself and the logo it shows.
 */
const OPEN = ["/api/stripe/webhook", "/api/health", "/api/test-site-login", "/drinq-logo-black.png", "/drinq-logo-yellow.png"];

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  // Let the "Not found" page know which address was asked for (for redirects).
  const headers = new Headers(req.headers);
  headers.set("x-drinq-path", path);
  const pass = () => NextResponse.next({ request: { headers } });
  if (OPEN.some((p) => path === p || path.startsWith(p + "/"))) return pass();

  // drinq.sg / www.drinq.sg before launch: the "Coming soon" page only.
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  if (isComingSoon(host)) {
    return new NextResponse(comingSoonPage(SHOP.telegramUrl), {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" },
    });
  }

  if (path === "/admin" || path.startsWith("/admin/")) {
    if (path === "/admin/login" || req.cookies.has(STAFF_COOKIE)) return pass();
    // Built from the forwarded host, so it works behind the hosting's proxy whatever the inside host name is.
    const base = `${req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "")}://${host || req.nextUrl.host}`;
    const to = new URL("/admin/login", base);
    if (path !== "/admin") to.searchParams.set("next", path + req.nextUrl.search);
    return NextResponse.redirect(to, { status: 307, headers: { "Cache-Control": "no-store" } });
  }

  const staging = process.env.STAGING_PASSWORD;
  if (!staging) return pass();
  if (req.cookies.get(TEST_COOKIE)?.value === (await testToken(staging.trim()))) return pass();

  if (req.method !== "GET" && req.method !== "HEAD") return new NextResponse("Test site: sign in first", { status: 401 });
  const wrong = req.nextUrl.searchParams.get("testpw") === "wrong";
  const next = req.nextUrl.pathname + req.nextUrl.search.replace(/[?&]testpw=wrong/, "").replace(/^&/, "?");
  return new NextResponse(loginPage(next, wrong), {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
