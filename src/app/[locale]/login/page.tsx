import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { LoginForm } from "@/components/LoginForm";
import { Icon } from "@/components/Icon";
import { shopName } from "@/lib/shop-settings";
import { shopSettings } from "@/lib/shop-settings-server";

export const dynamic = "force-dynamic";

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await getSessionUser();
  if (user) redirect(`/${safe}/today`);
  // The door carries the shop's own name, not the seed word: the two fields on the settings page
  // are what a person reads before they type a password.
  const shop = await shopSettings();
  const brand = shopName(shop.shop, safe, t(safe, "app"));

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="side relative hidden overflow-hidden p-10 lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="orb orb-a" />
        <div aria-hidden className="orb orb-b" />
        <div className="relative z-10 text-sm font-semibold tracking-wide opacity-80">{brand}</div>
        <div className="relative z-10">
          <h1 className="max-w-md text-4xl font-semibold leading-snug">{t(safe, "app_tag")}</h1>
          <ul className="mt-8 max-w-md space-y-3 text-sm">
            {([["wifi_off", "login_offline"], ["shifts", "login_fefo"], ["availability", "login_branches"]] as const).map(([icon, label], i) => (
              <li key={icon} className="glass animate-fade-up" style={{ animationDelay: `${0.15 + i * 0.1}s` }}>
                <span className="nav-icon"><Icon name={icon} className="h-[18px] w-[18px]" /></span>
                {t(safe, label)}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative z-10 text-xs opacity-60">{t(safe, "currency_note")}</div>
      </div>
      <div className="flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm">
          {/* The brand carries the screen on a phone, where the panel is hidden. */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent text-accent-ink shadow-sm">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.5 20.5a5 5 0 01-7-7l10-10a5 5 0 017 7zM8.5 8.5l7 7" /></svg>
            </span>
            <div>
              <div className="text-base font-semibold leading-tight">{brand}</div>
              <div className="text-[11px] text-muted">{t(safe, "app_tag")}</div>
            </div>
          </div>
          <h2 className="h1 mb-1">{t(safe, "sign_in")}</h2>
          <p className="muted mb-6">{t(safe, "app_tag")}</p>
          <LoginForm locale={safe} />
          <div className="mt-4 rounded-xl border border-line/70 p-3 text-center text-sm">
            <span className="text-muted">{safe === "ar" ? "أول مرة تستخدم Pharma؟" : "New to Pharma?"}</span>{" "}
            <a className="font-semibold text-accent underline-offset-4 hover:underline" href={`/${safe}/setup`}>
              {safe === "ar" ? "أسّس صيدليتك الآن" : "Set up a new pharmacy"}
            </a>
          </div>
          <div className="mt-8 flex items-center justify-between text-xs text-muted">
            <span>{t(safe, "currency_note")}</span>
            <a className="btn-ghost btn-sm" href={safe === "ar" ? "/en/login" : "/ar/login"}>
              {safe === "ar" ? "English" : "العربية"}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
