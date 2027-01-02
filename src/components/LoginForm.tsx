"use client";

import { clearPrivatePages } from "@/lib/pwa";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

/**
 * The door. Two fields and one button, with the craft the rest of the product carries: the field
 * that has focus lifts its own frame, the button shows the work it is doing, and a refusal lands
 * under the fields as one sentence with the reason it happened.
 *
 * The organization code is asked for only when the server says the same address exists in more than
 * one organization - the form never guesses and never shows a field nobody needs.
 */
export function LoginForm({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [org, setOrg] = useState("");
  const [needsOrg, setNeedsOrg] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ar = locale === "ar";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(needsOrg && org ? { email, password, organization: org } : { email, password }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({} as { next?: string }));
        await clearPrivatePages();
        router.replace(`/${locale}${data?.next ?? "/today"}`);
        router.refresh();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (data.error === "organization_required") {
        // One address, several organizations: the code is the only thing that separates them.
        setNeedsOrg(true);
        setError(ar ? "هذا البريد مسجّل في أكثر من مؤسسة. اكتب كود المؤسسة." : "This address belongs to more than one organization. Enter its code.");
      } else {
        setError(data.error === "too_many_attempts" ? t(locale, "too_many_attempts") : t(locale, "bad_credentials"));
      }
    } catch {
      setError(t(locale, "error_generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="login-form" noValidate>
      <div className="login-field">
        <input
          id="email" className="login-input" type="email" autoComplete="username" required
          dir="ltr" inputMode="email" spellCheck={false} placeholder=" "
          value={email} onChange={(e) => setEmail(e.target.value)}
          aria-label={t(locale, "email")}
        />
        <label className="login-label" htmlFor="email">{t(locale, "email")}</label>
        <span className="login-field-mark" aria-hidden>
          <svg viewBox="0 0 24 24"><path d="M3 6.5h18v11H3z" /><path d="m3.6 7 8.4 6 8.4-6" /></svg>
        </span>
      </div>

      <div className="login-field">
        <input
          id="password" className="login-input" type={showPassword ? "text" : "password"} autoComplete="current-password" required
          dir="ltr" placeholder=" " value={password} onChange={(e) => setPassword(e.target.value)}
          aria-label={t(locale, "password")}
        />
        <label className="login-label" htmlFor="password">{t(locale, "password")}</label>
        <span className="login-field-mark" aria-hidden>
          <svg viewBox="0 0 24 24"><rect x="4.5" y="10.5" width="15" height="9" rx="2.4" /><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" /></svg>
        </span>
        <button type="button" className="login-eye" onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? (ar ? "إخفاء كلمة المرور" : "Hide password") : (ar ? "إظهار كلمة المرور" : "Show password")}
                aria-pressed={showPassword}>
          {showPassword
            ? <svg viewBox="0 0 24 24" aria-hidden><path d="M3 3l18 18" /><path d="M10.6 6.2A9.6 9.6 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.7M6.3 7.9A17 17 0 0 0 2 12s3.6 6 10 6a9.9 9.9 0 0 0 4-.8" /></svg>
            : <svg viewBox="0 0 24 24" aria-hidden><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z" /><circle cx="12" cy="12" r="2.8" /></svg>}
        </button>
      </div>

      {needsOrg ? (
        <div className="login-field">
          <input
            id="organization" className="login-input" type="text" autoComplete="organization" required
            dir="ltr" placeholder=" " value={org} onChange={(e) => setOrg(e.target.value)}
            aria-label={ar ? "كود المؤسسة" : "Organization code"}
          />
          <label className="login-label" htmlFor="organization">{ar ? "كود المؤسسة" : "Organization code"}</label>
          <span className="login-field-mark" aria-hidden>
            <svg viewBox="0 0 24 24"><path d="M4 20V7.5L12 4l8 3.5V20" /><path d="M9 20v-6h6v6" /></svg>
          </span>
        </div>
      ) : null}

      {error ? (
        <p className="login-error" role="alert" data-testid="login-error">
          <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.4v.2" /></svg>
          <span>{error}</span>
        </p>
      ) : null}

      <button type="submit" className="login-submit" disabled={busy} data-testid="login-submit">
        {busy ? (
          <>
            <span className="login-spin" aria-hidden />
            {t(locale, "loading")}
          </>
        ) : (
          <>
            {t(locale, "sign_in")}
            <svg viewBox="0 0 24 24" aria-hidden className="login-submit-go"><path d="M5 12h13M12.5 5.5 19 12l-6.5 6.5" /></svg>
          </>
        )}
      </button>
    </form>
  );
}
