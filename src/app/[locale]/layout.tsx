import type { Metadata, Viewport } from "next";
import "../globals.css";
import { dir, isLocale, type Locale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "صيدلية | Pharma",
  description: "نظام كاشير ومخزون للصيدليات متعددة الفروع، يعمل بدون إنترنت",
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0f6855",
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
  return (
    <html lang={safe} dir={dir(safe)}>
      <body>{children}</body>
    </html>
  );
}
