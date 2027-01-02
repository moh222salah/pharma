import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { LoginForm } from "@/components/LoginForm";
import { Icon } from "@/components/Icon";
import { shopName } from "@/lib/shop-settings";
import { shopSettings } from "@/lib/shop-settings-server";
import { ShopLogo } from "@/components/ShopLogo";

export const dynamic = "force-dynamic";

/**
 * The door of the product. One screen on a phone with nothing to scroll: the shop's own mark and
 * name, the two fields, the button, and the two lines that tell a person which currency they are
 * working in and which language they are reading. Behind them a slow aurora and a few quiet medical
 * marks move, never over a field, and they stop entirely for anyone who asks for less motion.
 */
export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await getSessionUser();
  if (user) redirect(`/${safe}/today`);
  // The shop's own name when it is known; the product's name when it is not. Nothing is invented.
  const shop = await shopSettings();
  const named = shopName(shop.shop, safe, "");
  const brand = named || t(safe, "app");
  const ar = safe === "ar";

  return (
    <div className="login-page">
      <div aria-hidden className="login-aurora">
        <span /><span /><span />
      </div>
      <div aria-hidden className="login-marks">
        <span className="login-mark login-mark-a">
          <svg viewBox="0 0 24 24"><path d="M10.5 20.5a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7z" /><path d="M8.5 8.5l7 7" /></svg>
        </span>
        <span className="login-mark login-mark-b">
          <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
        </span>
        <span className="login-mark login-mark-c">
          <svg viewBox="0 0 24 24"><path d="M4 13h4l2.5 6 4-14 2.5 8h3" /></svg>
        </span>
      </div>

      <aside className="login-side">
        <div className="login-side-brand">
          <span className="login-pill" aria-hidden>
            <svg viewBox="0 0 24 24"><path d="M10.5 20.5a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7z" /><path d="M8.5 8.5l7 7" /></svg>
          </span>
          <span>{brand}</span>
        </div>
        <div>
          <h1 className="login-side-title">{t(safe, "app_tag")}</h1>
          <ul className="login-side-list">
            {([["wifi_off", "login_offline"], ["shifts", "login_fefo"], ["availability", "login_branches"]] as const).map(([icon, label], i) => (
              <li key={icon} style={{ animationDelay: `${0.15 + i * 0.1}s` }}>
                <span className="login-side-icon"><Icon name={icon} className="h-[18px] w-[18px]" /></span>
                {t(safe, label)}
              </li>
            ))}
          </ul>
        </div>
        <div className="login-side-foot">{t(safe, "currency_note")}</div>
      </aside>

      <main className="login-main">
        <div className="login-brand">
          {shop.profile.logo.light || shop.profile.logo.dark ? (
            <ShopLogo logo={shop.profile.logo} className="h-11 w-auto max-w-[160px] object-contain" />
          ) : null}
          <span className={shop.profile.logo.light || shop.profile.logo.dark ? "hidden" : "login-pill"} aria-hidden>
            <svg viewBox="0 0 24 24"><path d="M10.5 20.5a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7z" /><path d="M8.5 8.5l7 7" /></svg>
          </span>
          <div className="login-brand-text">
            <div className="login-brand-name">{brand}</div>
            <div className="login-brand-tag">{t(safe, "app_tag")}</div>
          </div>
        </div>

        <section className="login-card">
          <h2 className="login-title">{t(safe, "sign_in")}</h2>
          <p className="login-hint">{ar ? "أدخل بياناتك للدخول إلى النظام." : "Enter your details to open the system."}</p>
          <LoginForm locale={safe} />
        </section>

        <footer className="login-foot">
          <span className="login-currency">{t(safe, "currency_note")}</span>
          <a className="login-lang" href={ar ? "/en/login" : "/ar/login"} hrefLang={ar ? "en" : "ar"}>
            {ar ? "English" : "العربية"}
          </a>
        </footer>
      </main>
    </div>
  );
}
