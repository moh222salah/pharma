"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { t, type Locale } from "@/lib/i18n";
import { deviceId } from "@/lib/device";
import { pendingCount, failedSales } from "@/lib/offline";

/** What the shop keeps, what it can hand over, and how far behind the device is.
    Every figure here is read from the running app or the browser - none of it is a placeholder,
    and the two things the app cannot do yet say so in words instead of showing a dead control. */
export function DataPanel({ locale }: { locale: Locale }) {
  const [state, setState] = useState<{
    online: boolean;
    pending: number;
    refused: number;
    storage: { used: number; quota: number } | null;
    device: string;
    lastSync: string | null;
  }>({ online: true, pending: 0, refused: 0, storage: null, device: "", lastSync: null });

  useEffect(() => {
    let alive = true;
    const read = async () => {
      const pending = await pendingCount().catch(() => 0);
      const refused = (await failedSales().catch(() => [])).length;
      const storage = navigator.storage?.estimate ? await navigator.storage.estimate().catch(() => null) : null;
      let lastSync: string | null = null;
      try {
        lastSync = window.localStorage.getItem("pharma:last-sync");
      } catch {
        lastSync = null;
      }
      if (!alive) return;
      setState({
        online: navigator.onLine,
        pending,
        refused,
        storage: storage ? { used: storage.usage ?? 0, quota: storage.quota ?? 0 } : null,
        device: deviceId(),
        lastSync,
      });
    };
    read();
    const id = window.setInterval(read, 5000);
    window.addEventListener("online", read);
    window.addEventListener("offline", read);
    window.addEventListener("pharma:sync", read);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.removeEventListener("online", read);
      window.removeEventListener("offline", read);
      window.removeEventListener("pharma:sync", read);
    };
  }, []);

  const mb = (n: number) => `${(n / 1048576).toFixed(n > 10485760 ? 0 : 1)} MB`;
  const syncLine = state.refused > 0
    ? { tone: "bad", text: `${t(locale, "data_refused")} · ${state.refused}` }
    : state.pending > 0
      ? { tone: "warn", text: `${t(locale, "data_pending")} · ${state.pending}` }
      : { tone: "ok", text: t(locale, "data_all_sent") };

  return (
    <section className="panel mb-4" data-testid="data-panel">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-line pb-2">
        <div>
          <h2 className="h3">{t(locale, "data_title")}</h2>
          <p className="mt-0.5 text-xs text-muted">{t(locale, "data_sub")}</p>
        </div>
        <span className={`badge-${syncLine.tone === "ok" ? "ok" : syncLine.tone === "warn" ? "warn" : "bad"}`} data-testid="data-sync-state">
          {syncLine.text}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface-2/40 p-3" data-testid="data-device">
          <div className="text-[11px] font-medium text-muted">{t(locale, "data_device")}</div>
          <div className="mt-1 truncate font-mono text-[12px] text-ink" dir="ltr">{state.device || "—"}</div>
          <div className="mt-1 text-[11px] text-muted">
            {state.online ? t(locale, "data_online") : t(locale, "data_offline")}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface-2/40 p-3" data-testid="data-queue">
          <div className="text-[11px] font-medium text-muted">{t(locale, "data_queue")}</div>
          <div className="mt-1 text-lg font-bold tabular-nums text-ink" dir="ltr">{state.pending}</div>
          <div className="mt-1 text-[11px] text-muted">
            {state.refused > 0 ? `${t(locale, "data_refused")} · ${state.refused}` : t(locale, "data_queue_hint")}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface-2/40 p-3" data-testid="data-storage">
          <div className="text-[11px] font-medium text-muted">{t(locale, "data_storage")}</div>
          <div className="mt-1 text-lg font-bold tabular-nums text-ink" dir="ltr">
            {state.storage ? mb(state.storage.used) : "—"}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {state.storage && state.storage.quota > 0 ? `${t(locale, "data_storage_of")} ${mb(state.storage.quota)}` : t(locale, "data_storage_hint")}
          </div>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line p-3">
          <h3 className="text-[13px] font-bold text-ink">{t(locale, "data_backup")}</h3>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{t(locale, "data_backup_hint")}</p>
          <a className="btn-primary mt-2 h-11 w-full justify-center text-[13px]" href="/api/export/backup" data-testid="data-backup-download">
            {t(locale, "data_backup_action")}
          </a>
          <p className="mt-1.5 text-[10.5px] text-muted">{t(locale, "data_backup_note")}</p>
        </div>
        <div className="rounded-xl border border-line p-3">
          <h3 className="text-[13px] font-bold text-ink">{t(locale, "data_files")}</h3>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{t(locale, "data_files_hint")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <a className="btn-ghost btn-sm" href="/api/export/regulatory" data-testid="data-export-regulatory">{t(locale, "data_export_regulatory")}</a>
            <a className="btn-ghost btn-sm" href="/api/export/audit" data-testid="data-export-audit">{t(locale, "data_export_audit")}</a>
            <Link className="btn-ghost btn-sm" href={`/${locale}/import`} data-testid="data-import-link">{t(locale, "data_import")}</Link>
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-dashed border-line p-3" data-testid="data-later">
        <div className="text-[12px] font-semibold text-ink">{t(locale, "data_later_title")}</div>
        <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-muted">
          <li>· {t(locale, "data_later_backup")}</li>
          <li>· {t(locale, "data_later_restore")}</li>
        </ul>
      </div>
    </section>
  );
}
