"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { toCents } from "@/lib/admin-products";
import { allProducts } from "@/lib/catalogue";
import { db } from "@/lib/db";
import { getSetting, saveSetting, THEMES, WEEKDAYS, type DeliveryMethod, type Range, type Slide } from "@/lib/settings";
import { logActivity, requireStaff } from "@/lib/staff";

const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const time = (v: string, d: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
const done = (section: string) => { revalidatePath("/", "layout"); redirect(`/admin/settings?saved=${section}#${section}`); };

export async function saveStore(fd: FormData) {
  const me = await requireStaff("settings");
  const store = await getSetting("store");
  const products = await allProducts();
  const slides: Slide[] = [];
  for (let i = 0; i < 5; i++) {
    const k = (f: string) => `slide${i}.${f}`;
    const old = store.slides[i];
    const name = str(fd, k("product"), 200);
    const p = products.find((x) => x.name === name || x.slug === name);
    let image = str(fd, k("image"), 300);
    const file = fd.get(k("file"));
    if (file instanceof File && file.size > 0 && /^image\/(webp|png|jpeg)$/.test(file.type) && file.size < 4 * 1024 * 1024) {
      const img = await db.productImage.create({ data: { type: file.type, data: Buffer.from(await file.arrayBuffer()) } });
      image = `/img/${img.id}`;
    }
    const theme = str(fd, k("theme"), 20);
    slides.push({
      show: fd.get(k("show")) === "on" && !!(p ?? old?.slug),
      slug: p?.slug ?? (name ? old?.slug ?? "" : ""),
      pill: str(fd, k("pill"), 40), title: str(fd, k("title"), 60), highlight: str(fd, k("highlight"), 60), text: str(fd, k("text"), 160),
      theme: (theme in THEMES ? theme : "white") as Slide["theme"],
      image,
    });
  }
  const link = (k: string) => { const v = str(fd, k, 300); return /^https:\/\/\S+$/.test(v) ? v : ""; };
  await saveSetting("store", {
    ...store, announcement: str(fd, "announcement", 200), freeNote: str(fd, "freeNote", 300), slides,
    social: { facebook: link("facebook"), instagram: link("instagram"), tiktok: link("tiktok") },
  });
  await logActivity(me, "Changed settings: Homepage & store", "/admin/settings#homepage");
  done("homepage");
}

/** "09:00-22:30, 18:00-23:59" → ranges (bad parts are skipped). */
function ranges(v: string): Range[] {
  return v.split(",").map((x) => x.trim().match(/^([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ from: `${m[1]}:${m[2]}`, to: `${m[3]}:${m[4]}` }));
}

export async function saveDelivery(fd: FormData) {
  const me = await requireStaff("settings");
  const methods = await getSetting("delivery");
  const next: DeliveryMethod[] = methods.map((m) => {
    const k = (f: string) => `${m.id}.${f}`;
    const fee = toCents(fd.get(k("fee")));
    const free = toCents(fd.get(k("freeFrom")));
    const lead = Number(str(fd, k("leadHours"), 3));
    return {
      ...m,
      enabled: fd.get(k("enabled")) === "on",
      name: str(fd, k("name"), 60) || m.name,
      fee: fee !== null && !Number.isNaN(fee) ? fee : m.fee,
      freeFrom: free !== null && !Number.isNaN(free) ? free : 0,
      cutoff: time(str(fd, k("cutoff"), 5), m.cutoff),
      notice: str(fd, k("notice"), 800),
      ...(m.id === "COLLECT" ? { address: str(fd, k("address"), 200) } : {}),
      ...(m.id === "TIMED" ? { slots: ranges(str(fd, k("slots"), 400)), leadHours: Number.isFinite(lead) && lead >= 0 && lead <= 48 ? lead : m.leadHours } : {}),
      serviceDays: Object.fromEntries(WEEKDAYS.map(({ key }) => [key, fd.get(k(`${key}.service`)) === "on"])) as DeliveryMethod["serviceDays"],
      hours: Object.fromEntries(WEEKDAYS.map(({ key }) => [key, ranges(str(fd, k(`${key}.hours`), 200))])) as DeliveryMethod["hours"],
    };
  });
  await saveSetting("delivery", next);
  await logActivity(me, "Changed settings: Delivery", "/admin/settings#delivery");
  done("delivery");
}

export async function savePayments(fd: FormData) {
  const me = await requireStaff("settings");
  const p = await getSetting("payments");
  await saveSetting("payments", {
    testMode: fd.get("testMode") === "on",
    options: p.options.map((o) => ({ ...o, enabled: fd.get(`${o.id}.enabled`) === "on", name: str(fd, `${o.id}.name`, 40) || o.name, detail: str(fd, `${o.id}.detail`, 80) })),
  });
  await logActivity(me, "Changed settings: Payments", "/admin/settings#payments");
  done("payments");
}

export async function saveLoyalty(fd: FormData) {
  const me = await requireStaff("settings");
  const n = (k: string, min: number, max: number, d: number) => { const v = Number(fd.get(k)); return Number.isFinite(v) && v >= min && v <= max ? v : d; };
  const l = await getSetting("loyalty");
  const value = toCents(fd.get("blockValue"));
  await saveSetting("loyalty", {
    enabled: fd.get("enabled") === "on",
    earnPerDollar: n("earnPerDollar", 0, 100, l.earnPerDollar),
    block: Math.round(n("block", 1, 100000, l.block)),
    blockValue: value !== null && !Number.isNaN(value) && value > 0 ? value : l.blockValue,
    expiryMonths: Math.round(n("expiryMonths", 0, 120, l.expiryMonths)),
  });
  await logActivity(me, "Changed settings: Loyalty", "/admin/settings#loyalty");
  done("loyalty");
}
