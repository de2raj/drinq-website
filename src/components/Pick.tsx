"use client";
import { useId, useRef, useState } from "react";

export type PickOption = { value: string; label: string; sub?: string; pic?: string; flag?: boolean };

/**
 * A box to add something from a list: click it to see every choice, type to narrow it down, then click one
 * (or use ↑ ↓ and Enter). Our own list, so it looks and works the same in every browser.
 * `onNew` lets Enter add what was typed when it isn't in the list (e.g. a new search word).
 */
export function Pick({ options, onPick, onNew, placeholder, label, disabled, max = 80 }: {
  options: PickOption[]; onPick: (value: string) => void; onNew?: (text: string) => void;
  placeholder: string; label?: string; disabled?: boolean; max?: number;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hl, setHl] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = options.filter((o) => words.every((w) => `${o.label} ${o.sub ?? ""}`.toLowerCase().includes(w)));
  const shown = hits.slice(0, max);

  const pick = (o: PickOption) => { onPick(o.value); setQ(""); setHl(0); input.current?.focus(); };
  const enter = () => {
    const o = shown[hl] ?? (q.trim() ? hits.find((x) => x.label.toLowerCase() === q.trim().toLowerCase()) : undefined);
    if (o && (words.length || open)) return pick(o);
    if (onNew && q.trim()) { onNew(q.trim()); setQ(""); }
  };

  return (
    <div className={`pick${open ? " on" : ""}`}>
      <input
        ref={input} value={q} placeholder={placeholder} aria-label={label ?? placeholder} disabled={disabled} autoComplete="off"
        role="combobox" aria-expanded={open} aria-controls={id}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHl(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHl((h) => Math.min(shown.length - 1, h + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHl((h) => Math.max(0, h - 1)); }
          else if (e.key === "Enter") { e.preventDefault(); enter(); }
          else if (e.key === "Escape") { setOpen(false); }
        }}
      />
      <span className="pickarrow" aria-hidden="true">▾</span>
      {open && (
        <ul className="picklist" id={id} role="listbox">
          {shown.map((o, i) => (
            <li key={o.value} role="option" aria-selected={i === hl} className={i === hl ? "hl" : ""}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setHl(i)}>
              {o.pic ? <img className={o.flag ? "flag" : ""} src={o.pic} alt="" /> : null}
              <span>{o.label}</span>{o.sub && <small>{o.sub}</small>}
            </li>
          ))}
          {!shown.length && <li className="none">{onNew && q.trim() ? <>Press Enter to add &ldquo;{q.trim()}&rdquo;</> : options.length ? "Nothing matches" : "Nothing to add"}</li>}
          {hits.length > shown.length && <li className="none">…and {hits.length - shown.length} more. Type to narrow it down.</li>}
        </ul>
      )}
    </div>
  );
}
