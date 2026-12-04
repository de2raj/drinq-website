"use client";
import { useState } from "react";
import type { MenuLink, Menus } from "@/lib/settings";

const GROUPS: [keyof Menus, string][] = [["footerShop", "Footer: Shop with us"], ["footerHelp", "Footer: Help"], ["phoneMenu", "Phone menu: bottom links"]];

/** Edit link lists: rename, change address, reorder, add, remove. */
export function MenuEditor({ initial, suggestions, action }: { initial: Menus; suggestions: MenuLink[]; action: (fd: FormData) => void }) {
  const [m, setM] = useState<Menus>(initial);
  const edit = (g: keyof Menus, list: MenuLink[]) => setM({ ...m, [g]: list });
  return (
    <form action={action}>
      <input type="hidden" name="menus" value={JSON.stringify(m)} />
      <div className="menus">
        {GROUPS.map(([g, title]) => {
          const list = m[g];
          return (
            <section key={g} className="panel">
              <h2>{title}</h2>
              {list.map((l, i) => (
                <div key={i} className="mrow">
                  <input value={l.label} onChange={(e) => edit(g, list.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Label" aria-label="Label" />
                  <input value={l.href} onChange={(e) => edit(g, list.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)))} placeholder="/page or https://…" aria-label="Address" />
                  <button type="button" disabled={i === 0} onClick={() => { const c = [...list]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; edit(g, c); }} aria-label="Move up">↑</button>
                  <button type="button" disabled={i === list.length - 1} onClick={() => { const c = [...list]; [c[i + 1], c[i]] = [c[i], c[i + 1]]; edit(g, c); }} aria-label="Move down">↓</button>
                  <button type="button" onClick={() => edit(g, list.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
                </div>
              ))}
              <div className="madd">
                <select className="sel" value="" onChange={(e) => { const s = suggestions[Number(e.target.value)]; if (s) edit(g, [...list, s]); }} aria-label="Add a page">
                  <option value="">+ Add a page…</option>
                  {suggestions.map((s, i) => <option key={i} value={i}>{s.label} ({s.href})</option>)}
                </select>
                <button type="button" className="btn btn-sm btn-line" onClick={() => edit(g, [...list, { label: "", href: "" }])}>+ Custom link</button>
              </div>
            </section>
          );
        })}
      </div>
      <button className="btn">Save menus</button>
    </form>
  );
}
