"use client";
import { useActionState } from "react";
import { saveProfile, type UserFormState } from "@/app/admin/users/actions";

export function ProfileForm({ name }: { name: string }) {
  const [state, action, busy] = useActionState<UserFormState & { ok?: boolean }, FormData>(saveProfile, {});
  return (
    <form action={action} className="panel" style={{ maxWidth: 560 }}>
      {state.ok && <div className="notice">Saved.</div>}
      {state.error && <div className="notice bad">{state.error}</div>}
      <div className="field"><label htmlFor="p-name">Name</label><input id="p-name" name="name" defaultValue={name} /></div>
      <h2 style={{ marginTop: 10 }}>Change password</h2>
      <div className="field"><label htmlFor="p-cur">Current password</label><input id="p-cur" name="current" type="password" autoComplete="current-password" /></div>
      <div className="field"><label htmlFor="p-new">New password (at least 10 characters)</label><input id="p-new" name="password" type="password" autoComplete="new-password" /></div>
      <div className="field"><label htmlFor="p-again">New password again</label><input id="p-again" name="again" type="password" autoComplete="new-password" /></div>
      <p className="small">After a new password you&apos;ll be asked to sign in again.</p>
      <p style={{ marginTop: 12 }}><button className="btn" disabled={busy}>Save</button></p>
    </form>
  );
}
