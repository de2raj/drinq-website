import type { Metadata, Viewport } from "next";
import { Inter, Montserrat } from "next/font/google";
import "./globals.css";

const display = Montserrat({ subsets: ["latin"], weight: ["700", "800", "900"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });

export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(process.env.SITE_URL || "https://drinq.sg"),
  title: { default: "DRINQ — Drinks delivered across Singapore", template: "%s | DRINQ" },
  description: "Spirits, wine, beer and mixers delivered across Singapore. Same-day and next-day delivery, free from $200.",
  // Test site: keep it out of Google.
  ...(process.env.STAGING_PASSWORD ? { robots: { index: false, follow: false } } : {}),
});
export const viewport: Viewport = { themeColor: "#FFC515", width: "device-width", initialScale: 1 };


export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-SG" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
