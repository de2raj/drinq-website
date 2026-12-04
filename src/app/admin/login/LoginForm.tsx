"use client";
import { useActionState } from "react";
import { signInAction, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, busy] = useActionState<LoginState, FormData>(signInAction, {});
  return (
    <form action={action} className="box">
      <img src="/drinq-logo-black.png" alt="DRINQ" />
      <h1>Admin</h1>
      <p>Sign in with your staff email and password.</p>
      {state.error && <div className="notice bad">{state.error}</div>}
      <input type="hidden" name="next" value={next} />
      <div className="field"><label htmlFor="email">Email</label>
        <input id="email" name="email" autoComplete="username" defaultValue={state.email ?? ""} required autoFocus /></div>
      <div className="field"><label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required /></div>
      <button className="btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
