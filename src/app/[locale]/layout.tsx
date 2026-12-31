import type { Metadata, Viewport } from "next";
import { PwaShell } from "@/components/PwaShell";
import { Alexandria, Manrope } from "next/font/google";
import "../globals.css";
import { dir, isLocale, type Locale } from "@/lib/i18n";
import { shopSettings } from "@/lib/shop-settings-server";
import { themeCss } from "@/lib/theme";

const arabic = Alexandria({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-arabic",
  display: "swap",
});
const latin = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-latin",
  display: "swap",
});

/** The tab carries the shop's own name, the same two fields the settings page writes. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const shop = await shopSettings();
  const name = (safe === "ar" ? shop.shop.name_ar || shop.shop.name_en : shop.shop.name_en || shop.shop.name_ar).trim();
  return {
    title: name || "Pharma",
    description: "نظام كاشير ومخزون للصيدليات متعددة الفروع، يعمل بدون إنترنت",
    manifest: safe === "ar" ? "/manifest-ar.webmanifest" : "/manifest.webmanifest",
    icons: { icon: "/favicon.ico", apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "PHARMA" },
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  themeColor: "#1d4ed8",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export function generateStaticParams() {
  return [{ locale: "ar" }, { locale: "en" }];
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  // The shop's chosen colour is published as the stylesheet's own tokens, before paint, on every
  // route - so a button, a chip and the till band all retint from one stored value.
  const accent = themeCss((await shopSettings()).theme);
  return (
    <html lang={safe} dir={dir(safe)} className={`${arabic.variable} ${latin.variable}`}>
      <head>
        {/* The saved theme is set before paint, on every route. Without this the receipt page,
            which has no theme control of its own, came up light inside a dark app. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('pharma-theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.setAttribute('data-theme','dark');else document.documentElement.removeAttribute('data-theme');}catch(e){}",
          }}
        />
        {accent ? <style id="pharma-accent" dangerouslySetInnerHTML={{ __html: accent }} /> : null}
      </head>
      <body>
        <PwaShell locale={safe} />
        {children}
      </body>
    </html>
  );
}
