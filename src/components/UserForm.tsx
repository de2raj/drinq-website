"use client";
import { useActionState } from "react";
import { saveUser, type UserFormState } from "@/app/admin/users/actions";
import { ROLE_INFO, type Role } from "@/lib/roles";

export type UserInit = { id?: number; name: string; email: string; role: Role; active: boolean };

export function UserForm({ init, saved, isMe }: { init: UserInit; saved: boolean; isMe: boolean }) {
  const [state, action, busy] = useActionState<UserFormState, FormData>(saveUser, {});
  return (
    <form action={action} className="panel">
      {saved && !state.error && <div className="notice">Saved.</div>}
      {state.error && <div className="notice bad">{state.error}</div>}
      <input type="hidden" name="id" value={init.id ?? ""} />
      <div className="fields">
        <div className="field"><label htmlFor="u-name">Name</label><input id="u-name" name="name" defaultValue={init.name} required /></div>
        <div className="field"><label htmlFor="u-email">Email (used to sign in)</label><input id="u-email" name="email" type="email" defaultValue={init.email} required /></div>
        <div className="field full"><label htmlFor="u-pw">{init.id ? "New password (leave empty to keep the current one)" : "Password (at least 10 characters)"}</label>
          <input id="u-pw" name="password" type="text" autoComplete="new-password" minLength={10} required={!init.id} placeholder={init.id ? "Unchanged" : ""} /></div>
      </div>
      <h2 style={{ marginTop: 8 }}>Role</h2>
      <div className="roles">
        {(Object.keys(ROLE_INFO) as Role[]).map((r) => (
          <label key={r}><input type="radio" name="role" value={r} defaultChecked={init.role === r} disabled={isMe && r !== "admin"} />
            <span><b>{ROLE_INFO[r].label}</b>{ROLE_INFO[r].text}</span></label>
        ))}
      </div>
      {isMe && <input type="hidden" name="role" value="admin" />}
      <label className="agree"><input type="checkbox" className="check" name="active" defaultChecked={init.active} disabled={isMe} />
        <span>Can sign in. Untick to remove access straight away (their history stays).</span></label>
      {isMe && <input type="hidden" name="active" value="on" />}
      <p style={{ marginTop: 14 }}><button className="btn" disabled={busy}>{init.id ? "Save user" : "Add user"}</button></p>
    </form>
  );
}
