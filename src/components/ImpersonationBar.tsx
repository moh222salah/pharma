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
  return (
    <div data-impersonation-bar className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-[rgb(var(--warn)/.16)] px-3 py-1.5 text-center text-[12px] font-medium text-warn ring-1 ring-inset ring-[rgb(var(--warn)/.35)]">
      <span>
        {t(locale, "act_as_bar")} <b className="font-bold">{asName}</b>
        <span className="mx-1 text-muted" dir="ltr">{asEmail}</span>
        <span className="text-muted">· {t(locale, "act_as_instead")} {actorName}</span>
      </span>
      <button
        type="button"
        onClick={back}
        disabled={busy}
        data-testid="act-as-back"
        className="press-soft inline-flex min-h-[32px] items-center rounded-md bg-[rgb(var(--warn)/.22)] px-2.5 py-1 text-[12px] font-bold disabled:opacity-60"
      >
        {t(locale, "act_as_back")}
      </button>
    </div>
  );
}
