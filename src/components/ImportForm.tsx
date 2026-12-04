"use client";
import { useActionState } from "react";
import { importProducts, type ImportResult } from "@/app/admin/import/actions";

export function ImportForm() {
  const [r, action, busy] = useActionState<ImportResult, FormData>(importProducts, {});
  return (
    <form action={action}>
      <div className="field"><label htmlFor="i-file">CSV file</label><input id="i-file" name="file" type="file" accept=".csv,text/csv" required /></div>
      <label className="agree"><input type="checkbox" className="check" name="checkOnly" defaultChecked /><span>Only check: show what would change, don&apos;t save</span></label>
      <label className="agree"><input type="checkbox" className="check" name="addNew" /><span>Add new products for rows that match nothing (they start hidden)</span></label>
      <p style={{ marginTop: 12 }}><button className="btn" disabled={busy}>{busy ? "Reading…" : "Upload"}</button></p>
      {r.error && <div className="notice bad" style={{ marginTop: 12 }}>{r.error}</div>}
      {r.done && (
        <div className="notice" style={{ marginTop: 12 }}>
          <b>{r.checkOnly ? "Check only — nothing saved." : "Saved."}</b> {r.updated} to update, {r.added} new, {r.unchanged} unchanged{r.problems?.length ? `, ${r.problems.length} with problems` : ""}.
          {r.checkOnly && !!(r.updated || r.added) && <> Untick &quot;Only check&quot; and upload again to save.</>}
        </div>
      )}
      {!!r.problems?.length && <div className="panel badp"><h2>Problems (these rows were skipped)</h2><ul className="schecks">{r.problems.map((p, i) => <li key={i} className="bad">{p}</li>)}</ul></div>}
      {!!r.changes?.length && <div className="panel"><h2>{r.checkOnly ? "Would change" : "Changed"}</h2><ul className="implist">{r.changes.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
    </form>
  );
}
