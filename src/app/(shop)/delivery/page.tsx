import { pageMeta } from "@/lib/page-meta";
import { Info } from "@/components/Info";
import { money } from "@/lib/money";
import { getSetting } from "@/lib/settings";

export const generateMetadata = () => pageMeta("/delivery", { title: "Delivery options and times", description: "Same-day, 2-hour express, 3-hour time slots and next-day delivery across Singapore. Free from $200, or collect from Ubi." });
export const dynamic = "force-dynamic";

export default async function Page() {
  const methods = (await getSetting("delivery")).filter((m) => m.enabled);
  return (
    <Info title="Delivery">
      <p>Choose one of these at checkout.</p>
      {methods.map((m) => (
        <section key={m.id} id={m.id === "COLLECT" ? "collect" : m.id.toLowerCase()}>
          <h2>{m.name} — {m.fee ? money(m.fee) : "Free"}</h2>
          <ul>{m.notice.split("\n").filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ul>
          {m.address && <p><b>Address:</b> {m.address}</p>}
        </section>
      ))}
      <h2>ID check</h2>
      <p>We only hand over to someone aged 18 or over. Please have your NRIC, passport or driving licence ready.</p>
    </Info>
  );
}
