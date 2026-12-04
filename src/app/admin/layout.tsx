import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell, type NavItem } from "@/components/AdminShell";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · DRINQ Admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Admin has its own frame: no shop header, menu or footer, so staff never leave it by accident. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [toPrepare, unpaid] = await Promise.all([
    db.order.count({ where: { status: { in: ["PAID", "PREPARING"] } } }),
    db.order.count({ where: { status: "AWAITING_PAYMENT" } }),
  ]);
  const nav: NavItem[] = [
    { label: "Dashboard", href: "/admin", icon: "dash" },
    { label: "Orders", href: "/admin/orders", icon: "orders", badge: toPrepare, subs: [
      { label: "All orders", href: "/admin/orders" }, { label: "To prepare", href: "/admin/orders?s=todo" },
      { label: "Awaiting payment", href: "/admin/orders?s=AWAITING_PAYMENT" }, { label: "New order", href: "/admin/orders/new" }] },
    { label: "Products", href: "/admin/products", icon: "products", subs: [
      { label: "All products", href: "/admin/products" }, { label: "Add new", href: "/admin/products/new" },
      { label: "Sold out", href: "/admin/products?f=out" }, { label: "Not in ERP", href: "/admin/products?f=noerp" }] },
    { label: "Customers", href: "/admin/customers", icon: "customers", subs: [
      { label: "All customers", href: "/admin/customers" }, { label: "With account", href: "/admin/customers?f=members" }, { label: "Have points", href: "/admin/customers?f=points" }] },
    { label: "Pages", href: "/admin/pages", icon: "pages", gap: true, subs: [{ label: "All pages", href: "/admin/pages" }, { label: "Add new", href: "/admin/pages/new" }] },
    { label: "Blog", href: "/admin/posts", icon: "blog", subs: [{ label: "All posts", href: "/admin/posts" }, { label: "Add new", href: "/admin/posts/new" }] },
    { label: "Media", href: "/admin/media", icon: "media" },
    { label: "Menus", href: "/admin/menus", icon: "menus" },
    { label: "SEO", href: "/admin/seo", icon: "seo", gap: true, subs: [
      { label: "Overview", href: "/admin/seo" }, { label: "Categories & pages", href: "/admin/seo#pages" },
      { label: "Redirects", href: "/admin/seo#redirects" }, { label: "Site settings", href: "/admin/seo#site" }] },
    { label: "Emails", href: "/admin/emails", icon: "emails" },
    { label: "Settings", href: "/admin/settings", icon: "settings", gap: true, subs: [
      { label: "Homepage", href: "/admin/settings#homepage" }, { label: "Delivery", href: "/admin/settings#delivery" },
      { label: "Payments", href: "/admin/settings#payments" }, { label: "Loyalty", href: "/admin/settings#loyalty" }] },
  ];
  const alerts = [
    ...(toPrepare ? [{ label: `${toPrepare} to prepare`, href: "/admin/orders?s=todo" }] : []),
    ...(unpaid ? [{ label: `${unpaid} awaiting payment`, href: "/admin/orders?s=AWAITING_PAYMENT" }] : []),
  ];
  return (
    <Suspense>
      <AdminShell nav={nav} alerts={alerts}>{children}</AdminShell>
    </Suspense>
  );
}
