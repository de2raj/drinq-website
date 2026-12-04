import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UserForm } from "@/components/UserForm";
import { db } from "@/lib/db";
import type { Role } from "@/lib/roles";
import { currentStaff } from "@/lib/staff";
import { deleteUser } from "../actions";

export const metadata: Metadata = { title: "Edit user" };
const when = (d: Date) => d.toLocaleString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function EditUser({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ id }, sp, me] = await Promise.all([params, searchParams, currentStaff()]);
  const u = await db.staff.findUnique({ where: { id: Number(id) || 0 } });
  if (!u) notFound();
  const log = await db.activityLog.findMany({ where: { staffId: u.id }, orderBy: { createdAt: "desc" }, take: 15 });
  const isMe = me?.id === u.id;
  return (
    <div className="wrap admin">
      <p><Link className="u" href="/admin/users">← All users</Link></p>
      <h2 className="display atitle">{u.name}</h2>
      {sp.error === "self" && <div className="notice bad">You can&apos;t delete yourself.</div>}
      <div className="pgrid">
        <div>
          <UserForm init={{ id: u.id, name: u.name, email: u.email, role: u.role as Role, active: u.active }} saved={!!sp.saved} isMe={isMe} />
          {!isMe && (
            <form action={deleteUser} className="panel badp">
              <input type="hidden" name="id" value={u.id} />
              <h2>Delete user</h2>
              <p className="small">To stop someone signing in, untick &quot;Can sign in&quot; instead: that keeps their name on the activity log.</p>
              <p><button className="btn btn-sm btn-line">Delete {u.name}</button></p>
            </form>
          )}
        </div>
        <section className="panel">
          <h2>Recent activity</h2>
          {log.length ? (
            <div className="alist">{log.map((l) => (
              <div key={l.id} className="arow2"><span>{l.href ? <Link className="u" href={l.href}>{l.action}</Link> : l.action}<small>{when(l.createdAt)}</small></span></div>
            ))}</div>
          ) : <p className="small">Nothing yet.</p>}
          <p style={{ marginTop: 10 }}><Link className="u" href={`/admin/activity?who=${u.id}`}>See all →</Link></p>
        </section>
      </div>
    </div>
  );
}
