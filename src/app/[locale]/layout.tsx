import type { Metadata, Viewport } from "next";
import { PwaShell } from "@/components/PwaShell";
// The fonts ship with the app: fetching them from Google at build time broke CI and made a build depend on the network.
import "@fontsource-variable/alexandria/index.css";
import "@fontsource-variable/manrope/index.css";
// The emoji are ours, not the phone's: Noto Color Emoji (SIL Open Font License 1.1) is the glyph
// set WhatsApp itself shows on Android, so an emoji reads the same on every device instead of
// falling back to whatever font the handset ships.
import "@fontsource/noto-color-emoji/400.css";
import "../globals.css";
import { dir, isLocale, type Locale } from "@/lib/i18n";
import { shopSettings } from "@/lib/shop-settings-server";
import { themeCss } from "@/lib/theme";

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
    // The build the page is actually running, so a phone holding an old worker can be told
    // apart from a phone on the new build without guessing.
    other: { build: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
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
  const settings = await shopSettings();
  const accent = themeCss(settings.theme);
  // The browser needs the shop's money before it renders a single figure, or a price printed by the
  // server and the same price after hydration would disagree for a frame.
  const currencyScript = `window.__pharmaCurrency=${JSON.stringify(settings.profile.currency).replace(/</g, "\\u003c")};`;
  // The same for the clock: the zone and the order of a date's parts, before the first date is drawn.
  const basicsScript = `window.__pharmaBasics=${JSON.stringify({ timezone: settings.profile.basics.timezone, format: settings.profile.basics.date_format }).replace(/</g, "\\u003c")};`;
  return (
    <html lang={safe} dir={dir(safe)}>
      <head>
        {/* The saved theme is set before paint, on every route. Without this the receipt page,
            which has no theme control of its own, came up light inside a dark app. */}
        <script dangerouslySetInnerHTML={{ __html: currencyScript }} />
        <script dangerouslySetInnerHTML={{ __html: basicsScript }} />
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
