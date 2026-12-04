"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export type NavItem = { label: string; href: string; icon: keyof typeof ICONS; badge?: number; subs?: { label: string; href: string }[]; gap?: boolean };

const ICONS = {
  dash: "M3 13h8V3H3zm10 8h8V11h-8zM3 21h8v-6H3zm10-18v6h8V3z",
  orders: "M7 4h10l1 3H6zM5 7h14v13H5zM9 11h6",
  products: "M10 2h4v4l2 3v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z",
  customers: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 10c0-4 3-6 7-6s7 2 7 6m1-10a3 3 0 1 0 0-6m2 16c0-3-1-5-3-6",
  pages: "M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6",
  blog: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  media: "M3 5h18v14H3zm0 11 5-5 4 4 3-3 6 6M15.5 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3",
  menus: "M4 6h16M4 12h16M4 18h10",
  seo: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4.3-4.3",
  emails: "M3 5h18v14H3zm0 0 9 7 9-7",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8-3 2-1-2-4-2 1-2-1V5h-4v2l-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1v2h4v-2l2-1 2 1 2-4-2-1z",
};
const Icon = ({ k }: { k: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[k]} /></svg>
);

/** The admin area's own frame: top bar + sidebar. Every link stays inside admin; the shop opens in a new tab. */
export function AdminShell({ nav, alerts, children }: { nav: NavItem[]; alerts: { label: string; href: string }[]; children: React.ReactNode }) {
  const path = usePathname();
  const search = useSearchParams();
  const [open, setOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setOpen(false); setNewOpen(false); }, [path, search]);
  // List pages get their title from the menu; detail pages show their own.
  const top = nav.find((i) => i.href === path)?.label;
  const here = path + (search.toString() ? `?${search}` : "");
  const isOn = (href: string) => (href === "/admin" ? path === "/admin" : path === href.split(/[?#]/)[0] || path.startsWith(href.split(/[?#]/)[0] + "/"));

  return (
    <div className="adm">
      <header className="abar">
        <button type="button" className="aburger" aria-label="Admin menu" aria-expanded={open} onClick={() => setOpen(!open)}>☰</button>
        <Link href="/admin" className="alogo"><img src="/drinq-logo-yellow.png" alt="DRINQ" /><span>Admin</span></Link>
        <div className="anew">
          <button type="button" onClick={() => setNewOpen(!newOpen)} aria-expanded={newOpen}>＋ New</button>
          {newOpen && (
            <div className="anewmenu">
              <Link href="/admin/orders/new">Order</Link>
              <Link href="/admin/products/new">Product</Link>
              <Link href="/admin/pages/new">Page</Link>
              <Link href="/admin/posts/new">Blog post</Link>
              <Link href="/admin/seo#redirects">Redirect</Link>
            </div>
          )}
        </div>
        <span className="asp" />
        {alerts.map((a) => <Link key={a.href} href={a.href} className="aalert">{a.label}</Link>)}
        <a href="/" target="_blank" rel="noopener" className="ashop">View shop ↗</a>
      </header>
      <div className="abody">
        <nav className={`aside ${open ? "on" : ""}`} aria-label="Admin">
          {nav.map((it) => {
            const on = isOn(it.href);
            return (
              <div key={it.href} className={it.gap ? "agap" : ""}>
                <Link href={it.href} className={`ait ${on ? "on" : ""}`} aria-current={on && path === it.href ? "page" : undefined}>
                  <Icon k={it.icon} /><span>{it.label}</span>{!!it.badge && <b className="abadge">{it.badge}</b>}
                </Link>
                {on && it.subs && (
                  <div className="asub">
                    {it.subs.map((s) => <Link key={s.href} href={s.href} className={here === s.href ? "on" : ""}>{s.label}</Link>)}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        {open && <div className="ascrim" onClick={() => setOpen(false)} />}
        <div className="amain">
          {top && <h1 className="atitle2">{top}</h1>}
          {children}
        </div>
      </div>
    </div>
  );
}
