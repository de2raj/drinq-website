import type { Metadata } from "next";
import Link from "next/link";
import { UserForm } from "@/components/UserForm";

export const metadata: Metadata = { title: "Add user" };

export default function NewUser() {
  return (
    <div className="wrap admin">
      <p><Link className="u" href="/admin/users">← All users</Link></p>
      <h2 className="display atitle">Add user</h2>
      <UserForm init={{ name: "", email: "", role: "staff", active: true }} saved={false} isMe={false} />
    </div>
  );
}
