import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  // Test site: keep everything out of Google.
  if (process.env.STAGING_PASSWORD) return { rules: { userAgent: "*", disallow: "/" } };
  const site = (process.env.SITE_URL || "https://drinq.sg").replace(/\/$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/checkout", "/order/", "/cart", "/search", "/api/"] },
    sitemap: `${site}/sitemap.xml`,
  };
}
