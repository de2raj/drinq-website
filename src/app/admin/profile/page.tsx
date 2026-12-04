import type { Metadata } from "next";
import { ProfileForm } from "@/components/ProfileForm";
import { ROLE_INFO } from "@/lib/roles";
import { currentStaff } from "@/lib/staff";

export const metadata: Metadata = { title: "My profile" };

export default async function Profile() {
  const me = (await currentStaff())!;
  return (
    <div className="wrap admin">
      <h2 className="display atitle">My profile</h2>
      <p style={{ marginBottom: 14 }}>{me.email} · {ROLE_INFO[me.role].label}</p>
      {me.id === 0
        ? <div className="panel"><p>This is the built-in owner login. Its password is <b>ADMIN_PASSWORD</b> in the hosting settings. For day-to-day work, add yourself a personal account in Users.</p></div>
        : <ProfileForm name={me.name} />}
    </div>
  );
}
