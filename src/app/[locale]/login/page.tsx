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
        <div className="text-xs text-accent-ink/50">EGP</div>
        <div aria-hidden className="pointer-events-none absolute -bottom-24 end-[-80px] h-72 w-72 rounded-full bg-accent-hover/30 blur-3xl" />
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h2 className="h1 mb-1">{t(safe, "sign_in")}</h2>
          <p className="muted mb-6">{t(safe, "app_tag")}</p>
          <LoginForm locale={safe} />
        </div>
      </div>
    </div>
  );
}
