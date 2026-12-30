"use client";

import { clearPrivatePages } from "@/lib/pwa";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

export function LoginForm({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({} as { next?: string }));
        await clearPrivatePages();
        router.replace(`/${locale}${data?.next ?? "/today"}`);
        router.refresh();
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error === "too_many_attempts" ? t(locale, "too_many_attempts") : t(locale, "bad_credentials"));
    } catch {
      setError(t(locale, "error_generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="email">{t(locale, "email")}</label>
        <input aria-label={t(locale, "email")} id="email" className="input" type="email" autoComplete="username" required
               value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
      </div>
      <div>
        <label className="label" htmlFor="password">{t(locale, "password")}</label>
        <input aria-label={t(locale, "password")} id="password" className="input" type="password" autoComplete="current-password" required
               value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
      </div>
      {error ? <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</p> : null}
      <button className="btn-primary w-full" disabled={busy}>{busy ? t(locale, "loading") : t(locale, "sign_in")}</button>
    </form>
  );
}
