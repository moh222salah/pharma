import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { LoginForm } from "@/components/LoginForm";
import { shopName } from "@/lib/shop-settings";
import { shopSettings } from "@/lib/shop-settings-server";
import { ShopLogo } from "@/components/ShopLogo";
import { LoginStage } from "./LoginStage";
import "./login.css";

export const dynamic = "force-dynamic";

/**
 * The door of the product. The product's own name stands at the top of it on every visit; below it
 * the pharmacy that is signing in, the two fields and the button, on a navy stage that moves quietly
 * and stops entirely for anyone who asks for less motion.
 */
export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await getSessionUser();
  if (user) redirect(`/${safe}/today`);
  // The shop's own name when it is known. Nothing is invented.
  const shop = await shopSettings();
  const named = shopName(shop.shop, safe, "");
  const logo = shop.profile.logo.light || shop.profile.logo.dark;
  const ar = safe === "ar";

  return (
    <div className="login-page">
      <LoginStage />

      <header className="login-top">
        <h1 className="login-product" dir="ltr">Pharma <span>System</span></h1>
        <p className="login-product-tag">{ar ? "نظام إدارة الصيدليات بالكامل" : "Complete pharmacy management system"}</p>
      </header>

      <main className="login-main">
        <section className="login-card">
          <div className="login-card-in">
            <div className="login-emblem" aria-hidden={logo ? undefined : true}>
              <i /><i />
              {logo ? (
                <ShopLogo logo={shop.profile.logo} className="login-logo" />
              ) : (
                <span className="login-capsule">
                  <svg viewBox="0 0 24 24"><path d="M10.5 20.5a5 5 0 0 1-7-7l10-10a5 5 0 0 1 7 7z" /><path d="M8.5 8.5l7 7" /></svg>
                </span>
              )}
            </div>
            {named ? <p className="login-shop">{named}</p> : null}
            <h2 className="login-title">{t(safe, "sign_in")}</h2>
            <p className="login-hint">{ar ? "أدخل بياناتك للدخول إلى النظام." : "Enter your details to open the system."}</p>
            <LoginForm locale={safe} />
          </div>
        </section>

        <ul className="login-perks">
          {(["login_offline", "login_fefo", "login_branches"] as const).map((label) => (
            <li key={label}>{t(safe, label)}</li>
          ))}
        </ul>

        <footer className="login-foot">
          <span>{t(safe, "currency_note")}</span>
          <a className="login-lang" href={ar ? "/en/login" : "/ar/login"} hrefLang={ar ? "en" : "ar"}>
            {ar ? "English" : "العربية"}
          </a>
        </footer>
      </main>
    </div>
  );
}
