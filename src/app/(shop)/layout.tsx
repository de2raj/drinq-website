import { cookies } from "next/headers";
import { AgeGate } from "@/components/AgeGate";
import { CartProvider } from "@/components/CartProvider";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { menu } from "@/lib/catalogue";
import { currentCustomer } from "@/lib/customers";
import { freeGoals } from "@/lib/delivery";
import { pointsOf } from "@/lib/loyalty";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** The shop: header, menu, cart and footer. Admin has its own layout (src/app/admin/layout.tsx). */
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const verified = (await cookies()).get("drinq_age")?.value === "1";
  const [store, delivery, menus] = await Promise.all([getSetting("store"), getSetting("delivery"), getSetting("menus")]);
  // Free-delivery goals: next day always; same day only while it really is same-day.
  const tiers = freeGoals(delivery);
  const member = await headerMember();
  return (
    <CartProvider tiers={tiers}>
      {!!process.env.STAGING_PASSWORD && <div className="testbar">TEST SITE · orders here are not real · please don&apos;t pay</div>}
      <AgeGate verified={verified} />
      <Header menu={await menu()} announcement={store.announcement} member={member} links={menus.phoneMenu} />
      <main>{children}</main>
      <Footer member={member} />
    </CartProvider>
  );
}

async function headerMember() {
  const me = await currentCustomer().catch(() => null);
  if (!me) return null;
  return { first: me.name.split(" ")[0] || "Account", points: (await pointsOf(me.id)).balance };
}
