"use client";
import { useEffect, useState } from "react";

type Group = { section: string; items: { value: string; label: string; depth?: number }[] };

/** Bulk edit bar above the Products list. Row checkboxes belong to the form via form="bulk". */
export function BulkBar({ matching, groups }: { matching: number; groups: Group[] }) {
  const [picked, setPicked] = useState(0);
  const [action, setAction] = useState("");
  const [scope, setScope] = useState("picked");
  const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[name="ids"][form="bulk"]')];
  useEffect(() => {
    const count = () => setPicked(boxes().filter((b) => b.checked).length);
    document.addEventListener("change", count);
    return () => document.removeEventListener("change", count);
  }, []);
  const all = (on: boolean) => { boxes().forEach((b) => (b.checked = on)); setPicked(on ? boxes().length : 0); };
  const n = scope === "all" ? matching : picked;
  const needCat = action === "addcat" || action === "removecat";
  const needPct = action === "price" || action === "sale";

  return (
    <div className="bulkbar">
      <label className="ac"><input type="checkbox" className="check" checked={picked > 0 && picked === boxes().length} onChange={(e) => all(e.target.checked)} />This page</label>
      <select name="scope" className="sel" value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Which products">
        <option value="picked">{picked} ticked</option>
        <option value="all">All {matching} that match</option>
      </select>
      <select name="action" className="sel" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Bulk action">
        <option value="">Bulk action…</option>
        <option value="instock">Mark in stock</option>
        <option value="soldout">Mark sold out</option>
        <option value="show">Show in shop</option>
        <option value="hide">Hide from shop</option>
        <option value="sale">Put on sale (% off)</option>
        <option value="endsale">End sale (back to usual price)</option>
        <option value="price">Change price by %</option>
        <option value="addcat">Add to category</option>
        <option value="removecat">Remove from category</option>
      </select>
      {needCat && (
        <select name="cat" className="sel" required aria-label="Category">
          <option value="">Category…</option>
          {groups.map((g) => <optgroup key={g.section} label={g.section}>{g.items.filter((i) => i.value).map((i) => <option key={i.value} value={i.value}>{"\u00a0\u00a0".repeat(i.depth ?? 0)}{i.label}</option>)}</optgroup>)}
        </select>
      )}
      {needPct && <input name="pct" className="bpct" inputMode="decimal" required placeholder={action === "sale" ? "% off, e.g. 15" : "e.g. 5 or -10"} aria-label="Percent" />}
      <button className="btn btn-sm" disabled={!action || !n}
        onClick={(e) => { if (!confirm(`Apply to ${n} product${n === 1 ? "" : "s"}?`)) e.preventDefault(); }}>Apply to {n}</button>
    </div>
  );
}
