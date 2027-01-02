"use client";

import { clearPrivatePages } from "@/lib/pwa";
import { useState } from "react";
import { t, type Locale } from "@/lib/i18n";

/**
 * While someone is signed in as another person this bar is on every screen: who he is acting as,
 * and one action that puts his own session back. It is not a toast and cannot be dismissed - an
 * impersonated session you have forgotten about is how a shop gets changed by the wrong person.
 */
export function ImpersonationBar({ locale, asName, asEmail, actorName }: { locale: Locale; asName: string; asEmail: string; actorName: string }) {
  const [busy, setBusy] = useState(false);
  async function back() {
    setBusy(true);
    const res = await fetch("/api/impersonate/stop", { method: "POST" });
    if (res.ok) { await clearPrivatePages(); window.location.href = `/${locale}/users`; return; }
    setBusy(false);
    window.location.reload();
  }
  // His order, 13:08: the bar says one thing only - «معاينة النظام فقط» - and carries a small way
  // back. No name, no email, no explanation of what the mode blocks, and it stays one line so it
  // never pushes the cashier down. The server still refuses every write behind it.
  return (
    <div data-impersonation-bar className="sticky top-0 z-[60] flex h-8 items-center justify-between gap-2 bg-[rgb(var(--warn)/.14)] px-2.5 text-[11.5px] font-semibold text-warn ring-1 ring-inset ring-[rgb(var(--warn)/.3)]">
      <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
        <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5 shrink-0"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" strokeWidth="1.8"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/></svg>
        <span className="truncate">{locale === "ar" ? "معاينة النظام فقط" : "System preview only"}</span>
      </span>
      <button
        type="button"
        onClick={back}
        disabled={busy}
        data-testid="act-as-back"
        className="press-soft inline-flex h-6 shrink-0 items-center rounded-md bg-[rgb(var(--warn)/.2)] px-2 text-[11px] font-bold disabled:opacity-60"
      >
        {locale === "ar" ? "رجوع لحسابك" : "Back to your account"}
      </button>
    </div>
  );
}
