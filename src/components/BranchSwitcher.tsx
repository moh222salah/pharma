"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { t, type Dict } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type Branch = { id: string; code: string; short_code?: string | null; name_ar: string; name_en: string; address: string | null; phone: string | null; active: boolean };
type Data = { branches: Branch[]; main_id: string | null; active_id: string | null; can_manage: boolean };

/** Branches in a window over the screen: pick the one to operate, name the main one, add another. */
export function BranchSwitcher({ locale, onClose }: { locale: Locale; onClose: () => void }) {
  const tr = (k: keyof Dict) => t(locale, k);
  const [data, setData] = useState<Data | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function load() {
    try {
      const res = await fetch("/api/branches", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setError(true);
    }
  }

  useEffect(() => {
    load();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function send(method: "PATCH" | "POST", body: Record<string, unknown>) {
    setBusy(true);
    setError(false);
    try {
      const res = await fetch("/api/branches", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error();
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  // A full reload, so every screen and the cashier's saved catalogue follow the new branch.
  async function operate(id: string | null) {
    if (await send("PATCH", { branch_id: id })) window.location.reload();
  }

  async function makeMain(id: string) {
    if (await send("PATCH", { action: "main", branch_id: id })) await load();
  }

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    if (await send("POST", fields)) { setAdding(false); await load(); }
  }

  const manage = data?.can_manage ?? false;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={tr("branches_title")} data-testid="branch-switcher"
           className="flex max-h-[85vh] w-full max-w-lg animate-pop-in flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-pop"
           onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 border-b border-line p-4">
          <h2 className="text-base font-bold">{tr("branches_title")}</h2>
          <button className="btn-ghost btn-sm min-w-11" onClick={onClose} aria-label={tr("close")}>✕</button>
        </div>

        <div className="scroll-y min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
          {!data && !error ? <div className="skeleton h-20" /> : null}
          {error ? <div className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{tr("branches_error")}</div> : null}
          {manage ? (
            <button disabled={busy} onClick={() => operate(null)}
                    className={`press-soft flex min-h-[48px] w-full items-center justify-between rounded-2xl border p-3 text-sm font-semibold ${data?.active_id ? "border-line" : "border-accent bg-accent-soft"}`}>
              <span>{tr("branches_all")}</span>
              {data?.active_id ? null : <span className="text-xs text-accent">{tr("branches_current")}</span>}
            </button>
          ) : null}
          {data?.branches.filter((b) => b.active)
            .slice()
            // His order of 12:57: the list is the server's order and nothing else. The picker used
            // to pin the main branch first and sort the rest by code, which is exactly how two
            // screens ended up disagreeing about which branch is number one.
            .map((b) => {
            const current = data.active_id === b.id;
            return (
              <div key={b.id} className={`stagger-in rounded-2xl border p-3 ${current ? "border-accent bg-accent-soft" : "border-line"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{locale === "ar" ? b.name_ar : b.name_en}</div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span dir="ltr" className="shrink-0 rounded-md bg-accent/10 px-1.5 py-0.5 text-[10.5px] font-extrabold tabular-nums text-accent ring-1 ring-accent/20">{b.short_code ?? b.code}</span>
                      {/* His order of 13:03: a long address must not swallow the number. The address
                          wraps to two lines and the phone keeps its own line under it. */}
                      <span className="block text-xs text-muted">
                        {b.address ? <span dir="auto" className="line-clamp-2">{b.address}</span> : null}
                        {b.phone ? <span dir="ltr" className="mt-0.5 block tabular-nums">{b.phone}</span> : null}
                        {!b.address && !b.phone ? <span>{locale === "ar" ? "غير محدد" : "Not set"}</span> : null}
                      </span>
                    </div>
                  </div>
                  {data.main_id === b.id ? <span className="shrink-0 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">★ {tr("branches_main")}</span> : null}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {current ? <span className="text-xs font-semibold text-accent">✓ {tr("branches_current")}</span>
                    : manage ? <button disabled={busy} onClick={() => operate(b.id)} className="btn-primary btn-sm">{tr("branches_operate")}</button> : null}
                  {manage && data.main_id !== b.id ? <button disabled={busy} onClick={() => makeMain(b.id)} className="btn-ghost btn-sm">{tr("branches_set_main")}</button> : null}
                </div>
              </div>
            );
          })}

          {adding ? (
            <form onSubmit={add} className="grid gap-2 rounded-2xl border border-line p-3 sm:grid-cols-2">
              <input name="name_ar" required className="input" placeholder={tr("branches_name_ar")} aria-label={tr("branches_name_ar")} dir="rtl" />
              <input name="name_en" className="input" placeholder={tr("branches_name_en")} aria-label={tr("branches_name_en")} dir="ltr" />
              <input name="code" required className="input" placeholder={tr("branches_code")} aria-label={tr("branches_code")} dir="ltr" />
              <input name="phone" className="input" placeholder={tr("branches_phone")} aria-label={tr("branches_phone")} dir="ltr" />
              <input name="address" className="input sm:col-span-2" placeholder={tr("branches_address")} aria-label={tr("branches_address")} />
              <button disabled={busy} className="btn-primary sm:col-span-2">{tr("branches_save")}</button>
            </form>
          ) : null}
        </div>

        {manage && !adding ? (
          <div className="border-t border-line p-4">
            <button className="btn-primary w-full" onClick={() => setAdding(true)} data-testid="branch-add">{tr("branches_add")}</button>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
