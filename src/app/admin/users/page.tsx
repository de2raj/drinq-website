import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { ROLE_INFO, type Role } from "@/lib/roles";

export const metadata: Metadata = { title: "Users" };
const when = (d: Date | null) => (d ? d.toLocaleString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Never");

export default async function Users({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const sp = await searchParams;
  const users = await db.staff.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  return (
    <div className="wrap admin">
      {sp.deleted && <div className="notice">User deleted.</div>}
      <p style={{ marginBottom: 14 }}><Link className="btn btn-sm" href="/admin/users/new">+ Add user</Link> <Link className="btn btn-sm btn-line" href="/admin/activity">Activity log</Link></p>
      <table className="atable">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Last signed in</th><th></th></tr></thead>
        <tbody>
          <tr><td><b>Owner</b> <small>(built-in)</small></td><td>admin</td><td><span className="rolepill admin">Administrator</span></td><td>—</td><td><small>Password is ADMIN_PASSWORD in hosting</small></td></tr>
          {users.map((u) => (
            <tr key={u.id}>
              <td><Link className="u" href={`/admin/users/${u.id}`}><b>{u.name}</b></Link>{!u.active && <> <i className="ttag">NO ACCESS</i></>}</td>
              <td>{u.email}</td>
              <td><span className={`rolepill ${u.role}`}>{ROLE_INFO[u.role as Role]?.label ?? u.role}</span></td>
              <td>{when(u.lastLoginAt)}</td>
              <td><Link className="u" href={`/admin/users/${u.id}`}>Edit</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!users.length && <p className="small" style={{ marginTop: 12 }}>No staff accounts yet. Add one for each person, so everyone has their own sign-in and the activity log shows who did what.</p>}
      <section className="panel" style={{ marginTop: 18 }}>
        <h2>What each role can open</h2>
        <div className="alist">{(Object.keys(ROLE_INFO) as Role[]).map((r) => <div key={r} className="arow2"><span><b>{ROLE_INFO[r].label}</b><small>{ROLE_INFO[r].text}</small></span></div>)}</div>
      </section>
    </div>
  );
}
