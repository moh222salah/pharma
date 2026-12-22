import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await getSessionUser();
  if (user) redirect(`/${safe}/today`);

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-accent p-10 text-accent-ink lg:flex lg:flex-col lg:justify-between">
        <div className="text-sm font-semibold tracking-wide opacity-80">{t(safe, "app")}</div>
        <div className="relative z-10">
          <h1 className="max-w-sm text-3xl font-semibold leading-snug">{t(safe, "app_tag")}</h1>
          <ul className="mt-6 space-y-3 text-sm text-accent-ink/75">
            <li>• {t(safe, "install_note")}</li>
            <li>• {t(safe, "fefo_note")}</li>
            <li>• {t(safe, "vat_notice")}</li>
          </ul>
        </div>
        <div className="text-xs text-accent-ink/60">{t(safe, "currency_note")}</div>
        <div aria-hidden className="pointer-events-none absolute -bottom-24 end-[-80px] h-72 w-72 rounded-full bg-accent-hover/30 blur-3xl" />
      </div>
      <div className="flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm">
          {/* The brand carries the screen on a phone, where the panel is hidden. */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent text-accent-ink shadow-sm">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>
            </span>
            <div>
              <div className="text-base font-semibold leading-tight">{t(safe, "app")}</div>
              <div className="text-[11px] text-muted">{t(safe, "app_tag")}</div>
            </div>
          </div>
          <h2 className="h1 mb-1">{t(safe, "sign_in")}</h2>
          <p className="muted mb-6">{t(safe, "app_tag")}</p>
          <LoginForm locale={safe} />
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
