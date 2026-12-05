import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminShell, type NavItem } from "@/components/AdminShell";
import { db } from "@/lib/db";
import { areaOf, can, ROLE_INFO, type Area } from "@/lib/roles";
import { currentStaff } from "@/lib/staff";
import { signOutAction } from "./login/actions";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · DRINQ Admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Admin has its own frame: no shop header, menu or footer, so staff never leave it by accident. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-drinq-path") ?? "/admin";
  const me = await currentStaff();
  if (path === "/admin/login") {
    if (me) redirect("/admin");
    return <div className="alogin">{children}</div>;
  }
  if (!me) redirect(`/admin/login?next=${encodeURIComponent(path)}`);
  const ok = (a: Area) => can(me.role, a);

  const pendingReviews = ok("products") ? await db.review.count({ where: { status: "pending" } }).catch(() => 0) : 0;
  const [toPrepare, unpaid] = ok("orders") ? await Promise.all([
    db.order.count({ where: { status: { in: ["PAID", "PREPARING"] } } }),
    db.order.count({ where: { status: "AWAITING_PAYMENT" } }),
  ]) : [0, 0];
  const all: (NavItem & { area?: Area })[] = [
    { label: "Dashboard", href: "/admin", icon: "dash" },
    { label: "Orders", area: "orders", href: "/admin/orders", icon: "orders", badge: toPrepare, subs: [
      { label: "All orders", href: "/admin/orders" }, { label: "To prepare", href: "/admin/orders?s=todo" },
      { label: "Awaiting payment", href: "/admin/orders?s=AWAITING_PAYMENT" }, { label: "New order", href: "/admin/orders/new" }] },
    { label: "Products", area: "products", href: "/admin/products", icon: "products", subs: [
      { label: "All products", href: "/admin/products" }, { label: "Add new", href: "/admin/products/new" },
      { label: "Sold out", href: "/admin/products?f=out" }, { label: "Not in ERP", href: "/admin/products?f=noerp" },
      { label: "Categories", href: "/admin/products/categories" }, { label: "Import / export", href: "/admin/import" }] },
    { label: "Discount codes", area: "products", href: "/admin/coupons", icon: "tag" },
    { label: "Reviews", area: "products", href: "/admin/reviews", icon: "star", badge: pendingReviews, subs: [
      { label: "Waiting", href: "/admin/reviews" }, { label: "Approved", href: "/admin/reviews?s=approved" }, { label: "Hidden", href: "/admin/reviews?s=hidden" }] },
    { label: "Customers", area: "customers", href: "/admin/customers", icon: "customers", subs: [
      { label: "All customers", href: "/admin/customers" }, { label: "With account", href: "/admin/customers?f=members" }, { label: "Have points", href: "/admin/customers?f=points" }] },
    { label: "Pages", area: "content", href: "/admin/pages", icon: "pages", gap: true, subs: [{ label: "All pages", href: "/admin/pages" }, { label: "Add new", href: "/admin/pages/new" }] },
    { label: "Blog", area: "content", href: "/admin/posts", icon: "blog", subs: [{ label: "All posts", href: "/admin/posts" }, { label: "Add new", href: "/admin/posts/new" }] },
    { label: "Media", area: "content", href: "/admin/media", icon: "media" },
    { label: "Menus", area: "content", href: "/admin/menus", icon: "menus" },
    { label: "Search", area: "products", href: "/admin/search", icon: "search" },
    { label: "SEO", area: "seo", href: "/admin/seo", icon: "seo", gap: true, subs: [
      { label: "Overview", href: "/admin/seo" }, { label: "Categories & pages", href: "/admin/seo#pages" },
      { label: "Redirects", href: "/admin/seo#redirects" }, { label: "Site settings", href: "/admin/seo#site" }] },
    { label: "Emails", area: "emails", href: "/admin/emails", icon: "emails" },
    { label: "Reports", area: "reports", href: "/admin/reports", icon: "chart" },
    { label: "Users", area: "users", href: "/admin/users", icon: "users", gap: true, subs: [
      { label: "All users", href: "/admin/users" }, { label: "Add new", href: "/admin/users/new" }, { label: "Activity log", href: "/admin/activity" }] },
    { label: "Settings", area: "settings", href: "/admin/settings", icon: "settings", subs: [
      { label: "Homepage", href: "/admin/settings#homepage" }, { label: "Delivery", href: "/admin/settings#delivery" },
      { label: "Payments", href: "/admin/settings#payments" }, { label: "Loyalty", href: "/admin/settings#loyalty" }] },
  ];
  // Drop what this person can't open; keep a section's gap on the first item still shown after it.
  const nav: NavItem[] = [];
  let gap = false;
  for (const { area, ...it } of all) {
    gap ||= !!it.gap;
    if (area && !ok(area)) continue;
    nav.push({ ...it, gap: nav.length > 0 && gap });
    gap = false;
  }
  const newLinks = [
    ok("orders") && { label: "Order", href: "/admin/orders/new" },
    ok("products") && { label: "Product", href: "/admin/products/new" },
    ok("content") && { label: "Page", href: "/admin/pages/new" },
    ok("content") && { label: "Blog post", href: "/admin/posts/new" },
    ok("products") && { label: "Discount code", href: "/admin/coupons?new" },
    ok("seo") && { label: "Redirect", href: "/admin/seo#redirects" },
    ok("users") && { label: "User", href: "/admin/users/new" },
  ].filter(Boolean) as { label: string; href: string }[];
  const area = areaOf(path);
  const allowed = !area || ok(area);

  const alerts = [
    ...(toPrepare ? [{ label: `${toPrepare} to prepare`, href: "/admin/orders?s=todo" }] : []),
    ...(unpaid ? [{ label: `${unpaid} awaiting payment`, href: "/admin/orders?s=AWAITING_PAYMENT" }] : []),
  ];
  return (
    <Suspense>
      <AdminShell nav={nav} alerts={alerts} newLinks={newLinks} me={{ name: me.name, role: ROLE_INFO[me.role].label }} signOut={signOutAction}>
        {allowed ? children : (
          <div className="panel anoaccess">
            <h2>No access</h2>
            <p>Your role ({ROLE_INFO[me.role].label}) can&apos;t open this part of admin. Ask an administrator if you need it.</p>
            <p><Link className="btn btn-sm" href="/admin">Back to the dashboard</Link></p>
          </div>
        )}
      </AdminShell>
    </Suspense>
  );
}
