"use client";

import { FormArt } from "./FormArt";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fmtDate } from "@/lib/dates";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type BranchLine = { branch_id: string; branch: string; code: string; available: number; expired: number; nearest_expiry: string | null };
type Item = { id: string; sku: string; name_ar: string; name_en: string | null; total: number; branches: BranchLine[] };
type Suggestion = { id: string; name_ar: string; sku: string; sellable: number; expired: number; nearest_expiry: string | null };

function BranchTable({
  locale, branches, myBranch, canTransfer,
}: {
  locale: Locale;
  branches: BranchLine[];
  myBranch: string | null;
  canTransfer: boolean;
}) {
  if (!branches.length) return <p className="mt-2 text-xs text-muted">{t(locale, "no_stock_branch")}</p>;
  return (
    <>
      {/* Phone: one block per branch, so nothing is cut off and the action is reachable. */}
      <ul className="mt-2 divide-y divide-line lg:hidden">
        {branches.map((b) => (
          <li key={b.branch_id} className="py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">
                {b.branch}
                {b.branch_id === myBranch ? <span className="ms-1 text-[11px] text-muted">({t(locale, "my_branch")})</span> : null}
              </span>
            </div>
            {/* The number above is the answer; this line says what it is and what else the
                shelf holds. A label with no value beside it reads as a second, empty figure. */}
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <span>{t(locale, "available")}: <span dir="ltr" className="tabular-nums text-ink">{b.available}</span></span>
              <span className={b.expired > 0 ? "text-danger" : ""}>{t(locale, "branch_expired")}: <span dir="ltr">{b.expired}</span></span>
              <span>{t(locale, "nearest_expiry_label")}: <span dir="ltr">{b.nearest_expiry ? fmtDate(b.nearest_expiry) : "—"}</span></span>
            </div>
            {canTransfer && b.available > 0 && b.branch_id !== myBranch ? (
              <Link className="btn-ghost btn-sm mt-2 inline-flex min-h-[44px]" href={`/${locale}/transfers?from=${b.branch_id}`}>
                {t(locale, "request_transfer")}
              </Link>
            ) : null}
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto lg:block">
        <table className="table mt-2 min-w-[420px]">
          <thead>
            <tr>
              <th>{t(locale, "branch")}</th>
              <th className="text-end">{t(locale, "available")}</th>
              <th className="text-end">{t(locale, "branch_expired")}</th>
              <th>{t(locale, "nearest_expiry_label")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {branches.map((b) => (
              <tr key={b.branch_id}>
                <td>
                  {b.branch}
                  {b.branch_id === myBranch ? <span className="ms-1 text-[11px] text-muted">({t(locale, "my_branch")})</span> : null}
                </td>
                <td className={`text-end tabular-nums ${b.available === 0 ? "text-muted" : ""}`} dir="ltr">{b.available}</td>
                <td className={`text-end tabular-nums ${b.expired > 0 ? "text-danger" : "text-muted"}`} dir="ltr">{b.expired}</td>
                <td className="whitespace-nowrap text-xs text-muted" dir="ltr">
                  {b.nearest_expiry ? fmtDate(b.nearest_expiry) : "—"}
                </td>
                <td className="text-end">
                  {canTransfer && b.available > 0 && b.branch_id !== myBranch ? (
                    <Link className="btn-ghost btn-sm whitespace-nowrap min-h-[44px]" href={`/${locale}/transfers?from=${b.branch_id}`}>
                      {t(locale, "request_transfer")}
                    </Link>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function AvailabilityPanel({
  locale, myBranch, canTransfer, suggestions, branchName, initial,
}: {
  locale: Locale;
  branches: { id: string; name_ar: string }[];
  myBranch: string | null;
  canTransfer: boolean;
  suggestions: Suggestion[];
  branchName: string | null;
  initial: Item[];
}) {
  const [term, setTerm] = useState("");
  const [items, setItems] = useState<Item[] | null>(initial);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initial[0]?.id ?? null);
  const seq = useRef(0);

  useEffect(() => {
    // Clearing the search goes back to the catalogue without collapsing what is open.
    if (term.trim().length < 2) { setItems(initial); setSearching(false); return; }
    setSearching(true);
    const mine = ++seq.current;
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/availability?q=${encodeURIComponent(term.trim())}`, { cache: "no-store" });
        const json = await res.json();
        if (mine !== seq.current) return;
        const list: Item[] = json.items ?? [];
        setItems(list);
        // The first result opens with its branches already visible: the per-branch answer is
        // the reason this screen exists, so it is never hidden behind another tap.
        setOpenId(list[0]?.id ?? null);
      } catch {
        if (mine === seq.current) setItems([]);
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [term]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0">
        <section className="card card-pad">
          <label className="label" htmlFor="avail-q">{t(locale, "availability_search")}</label>
          <input
aria-label={t(locale, "availability_search")}             id="avail-q"
            className="input"
            value={term}
            autoComplete="off"
            onChange={(e) => setTerm(e.target.value)}
            placeholder=""
          />
          {term.trim().length < 2 && !(items && items.length) ? <p className="mt-2 text-xs text-muted">{t(locale, "availability_empty")}</p> : null}
          {busy && searching ? <div className="skeleton mt-3 h-10 w-full" /> : null}
          {items && !items.length && !busy && searching ? <p className="mt-3 text-sm text-muted">{t(locale, "availability_no_match")}</p> : null}
        </section>

        {items && items.length ? (
          <ul className="mt-3 space-y-2">
            {items.map((it) => {
              const open = openId === it.id;
              return (
                <li key={it.id} className="card card-pad min-w-0" data-testid={`availability-item-${it.sku}`}>
                  <button
                    className="press-soft flex min-h-[44px] w-full items-start justify-between gap-3 text-start"
                    onClick={() => setOpenId(open ? null : it.id)}
                    aria-expanded={open}
                  >
                    <FormArt names={[it.name_ar, it.name_en]} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{it.name_ar}</span>
                      <span className="block truncate text-xs text-muted" dir="ltr">{it.sku}</span>
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {it.branches.filter((b) => b.available > 0).map((b) => (
                          <span key={b.branch_id} className="badge-muted text-[11px]">{b.branch} <b className="ms-1 tabular-nums" dir="ltr">{b.available}</b></span>
                        ))}
                        {it.total <= 0 ? <span className="badge-bad text-[11px]">{t(locale, "out_everywhere")}</span> : null}
                      </span>
                    </span>
                    <span className="shrink-0 text-end">
                      <span className="block text-lg font-semibold tabular-nums" dir="ltr">{it.total}</span>
                      <span className="block text-[11px] text-muted">{t(locale, "total_all_branches")}</span>
                    </span>
                  </button>
                  <div className={open ? "w-full overflow-x-auto" : "hidden"}>
                    <BranchTable locale={locale} branches={it.branches} myBranch={myBranch} canTransfer={canTransfer} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <aside className="space-y-4">
        <section className="card card-pad">
          <h2 className="h2 mb-1">{t(locale, "low_stock")}</h2>
          <p className="mb-2 text-xs text-muted">
            {branchName ? `${branchName} · ` : ""}{t(locale, "low_stock_hint")}
          </p>
          {suggestions.length ? (
            <ul className="divide-y divide-line">
              {suggestions.map((s) => (
                <li key={s.id} className="py-2">
                  <button className="press-soft flex min-h-[44px] w-full items-start justify-between gap-2 text-start" onClick={() => { setTerm(s.sku); }}>
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{s.name_ar}</span>
                      <span className="block text-[11px] text-muted">
                        {s.nearest_expiry ? <>{t(locale, "nearest_expiry_label")}: <span dir="ltr">{fmtDate(s.nearest_expiry)}</span></> : t(locale, "no_stock_branch")}
                      </span>
                    </span>
                    <span className="shrink-0 text-end text-xs">
                      <span className={`block tabular-nums ${s.sellable === 0 ? "text-danger" : "text-warn"}`} dir="ltr">{s.sellable}</span>
                      {s.expired > 0 ? <span className="block tabular-nums text-danger" dir="ltr">{s.expired} {t(locale, "branch_expired")}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{t(locale, "low_stock_empty")}</p>}
        </section>
      </aside>
    </div>
  );
}
