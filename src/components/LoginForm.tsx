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
  // An email can belong to more than one organization. The field only appears when the server
  // says so, so a person who belongs to one shop never sees a question about organizations.
  const [org, setOrg] = useState("");
  const [orgChoices, setOrgChoices] = useState<{ slug: string; name: string }[] | null>(null);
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
        body: JSON.stringify({ email, password, org: org || undefined }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({} as { next?: string }));
        await clearPrivatePages();
        router.replace(`/${locale}${data?.next ?? "/today"}`);
        router.refresh();
        return;
      }
      const data = await res.json().catch(() => ({} as { error?: string; orgs?: { slug: string; name: string }[] }));
      if (data.error === "org_required") {
        setOrgChoices(data.orgs ?? []);
        setError(t(locale, "organization_required"));
        return;
      }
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
      {orgChoices ? (
        <div>
          <label className="label" htmlFor="org">{t(locale, "organization")}</label>
          <input aria-label={t(locale, "organization")} id="org" className="input" list="org-choices" dir="ltr"
                 placeholder={t(locale, "organization_hint")} value={org} onChange={(e) => setOrg(e.target.value)} />
          <datalist id="org-choices">
            {orgChoices.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </datalist>
        </div>
      ) : null}
      {error ? <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</p> : null}
      <button className="btn-primary w-full" disabled={busy}>{busy ? t(locale, "loading") : t(locale, "sign_in")}</button>
    </form>
  );
}
