import Link from "next/link";
import { pageMeta } from "@/lib/page-meta";
import { postMeta } from "@/lib/post-meta";
import { money } from "@/lib/money";
import { publishedPage, renderMarkdown, splitAtDeliveryOptions } from "@/lib/posts";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

const FALLBACK = { title: "Delivery options and times", description: "Same-day, 2-hour express, 3-hour time slots and next-day delivery across Singapore. Free from $200, or collect from Ubi." };
const ID_CHECK = "## ID check\nWe only hand over to someone aged 18 or over. Please have your NRIC, passport or driving licence ready.";

export async function generateMetadata() {
  const page = await publishedPage("delivery");
  return page ? postMeta(page) : pageMeta("/delivery", FALLBACK);
}

/**
 * The text is the "delivery" page in Admin → Pages; the options (names, fees, rules, address) come from
 * Admin → Settings → Delivery and go where the page has the line [delivery options].
 */
export default async function Page() {
  const [page, all] = await Promise.all([publishedPage("delivery"), getSetting("delivery")]);
  const methods = all.filter((m) => m.enabled);
  const [before, after] = page ? splitAtDeliveryOptions(page.content ?? "") : ["Choose one of these at checkout.", ID_CHECK];
  const title = page?.title || "Delivery";
  return (
    <div className="wrap">
      <article className="info post">
        <div className="crumbs"><Link href="/">Home</Link> / {title}</div>
        <h1 className="display">{title}</h1>
        {page?.cover && <img className="pcover" src={page.cover} alt="" />}
        {before.trim() && <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(before) }} />}
        <div className="md">
          {methods.map((m) => (
            <section key={m.id} id={m.id === "COLLECT" ? "collect" : m.id.toLowerCase()}>
              <h2>{m.name} — {m.fee ? money(m.fee) : "Free"}</h2>
              <ul>{m.notice.split("\n").filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ul>
              {m.address && <p><b>Address:</b> {m.address}</p>}
            </section>
          ))}
        </div>
        {after.trim() && <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(after) }} />}
      </article>
    </div>
  );
}
