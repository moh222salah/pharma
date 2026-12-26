"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { t, type Locale } from "@/lib/i18n";

/**
 * The door on a person's card: enter the system as him. It only asks; the server decides - and it
 * refuses an admin reaching the owner, a disabled account, or anyone outside the caller's staff
 * scope, whatever this button did.
 */
export function ImpersonateButton({ locale, userId, name, wide = false }: { locale: Locale; userId: string; name: string; wide?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function enter() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/users/${userId}/impersonate`, { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const reason = body?.error === "user_inactive" ? t(locale, "act_as_inactive") : t(locale, "act_as_refused");
        setError(reason);
        setBusy(false);
        return;
      }
      start(() => router.refresh());
      // A full load, not a soft navigation: every screen has to re-read the new identity.
      window.location.reload();
    } catch {
      setError(t(locale, "act_as_refused"));
      setBusy(false);
    }
  }

  return (
    <span className={`inline-flex flex-col items-stretch gap-1 ${wide ? "w-full" : ""}`}>
      <button
        type="button"
        onClick={enter}
        disabled={busy || pending}
        data-testid={`act-as-${userId}`}
        title={`${t(locale, "act_as_enter")} — ${name}`}
        aria-label={`${t(locale, "act_as_enter")} — ${name}`}
        className={`press-soft inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft disabled:opacity-50 ${wide ? "w-full" : ""}`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <path d="M10 17l5-5-5-5" />
          <path d="M15 12H3" />
        </svg>
        <span className={wide ? "inline" : "hidden sm:inline"}>{t(locale, "act_as_enter")}</span>
      </button>
      {error ? <span className="text-[11px] text-danger" role="alert">{error}</span> : null}
    </span>
  );
}
