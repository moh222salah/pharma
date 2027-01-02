"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { t, type Locale } from "@/lib/i18n";
import { deviceId } from "@/lib/device";
import { pendingCount, failedSales } from "@/lib/offline";
import { BACKUP_HOURS, BACKUP_LAST, downloadBackup } from "@/lib/backup-client";

/* His order of 13:05: the regulatory files and the backup were three loose blocks, one of them a
   note written for a developer. This is one section with a header and three cards: what the shop
   hands an inspector, the copy it keeps, and the state of this device. Every figure is read from
   the running app or the browser, and the one thing the program cannot do says so in his language
   instead of naming a script. */

const HOURS = [6, 12, 24, 168];

const TEXT = {
  ar: {
    title: "البيانات والملفات",
    sub: "اللي بيتسلّم للجهات الرقابية، والنسخة الاحتياطية، وحالة الجهاز",
    files: "ملفات جاهزة للجهات الرقابية",
    files_hint: "الملف اللي بيتطلب منك لما حد يسأل: كل وحدة خرجت من الرف، أو سجل النشاط كامل.",
    regulatory: "سجل الصرف الرقابي",
    regulatory_hint: "كل وحدة خرجت من الرف: الصنف، التشغيلة، تاريخ الانتهاء، الفرع، والوقت.",
    audit: "سجل النشاط",
    audit_hint: "كل حركة على النظام ومن عملها، مرتّبة بالوقت.",
    importer: "استيراد من ملف",
    importer_hint: "إدخال أصناف ومخزون من ملف جاهز.",
    download: "تنزيل",
    open: "فتح",
    backup: "النسخة الاحتياطية الكاملة",
    backup_hint: "نسخة من بيانات الصيدلية كلها، من غير كلمات المرور.",
    auto: "نسخة تلقائية",
    off: "موقوفة",
    h: ["كل ٦ ساعات", "كل ١٢ ساعة", "كل يوم", "كل أسبوع"],
    now: "أخذ نسخة الآن",
    busy: "جارٍ التجهيز",
    last: "آخر نسخة",
    never: "لم تُؤخذ بعد",
    ok: "تمّت",
    failed: "فشلت — جرّب تاني",
    failed_now: "تعذّر أخذ النسخة.",
    keep: "الملف بينزل على الجهاز ده، فاحفظه في مكان آمن.",
    restore: "الاستعادة",
    restore_text: "تُرجَّع النسخة على السيرفر عن طريق الدعم الفني، ومش من داخل البرنامج.",
    device: "الجهاز",
    online: "متصل الآن",
    offline: "غير متصل — الشغل بيكمل ويتزامن لوحده",
    queue: "في انتظار الإرسال",
    queue_hint: "مفيش حاجة مستنية",
    refused: "بيوع مرفوضة",
    storage: "محفوظ على الجهاز",
    storage_hint: "المتصفح مش بيقول المساحة",
    of: "من",
    this_device: "الجهاز اللي في إيدك",
    copy: "نقل",
    copied: "اتنقل",
    copy_fail: "مقدرتش أنقل",
    queue_zero: "مفيش حاجة مستنية",
    queue_some: "في الطريق للسيرفر",
    storage_free: "الباقي",
  },
  en: {
    title: "Data and files",
    sub: "What an inspector gets, the copy you keep, and this device's state",
    files: "Files ready for an inspector",
    files_hint: "The file that is asked for when someone checks: every unit that left the shelf, or the full activity log.",
    regulatory: "Dispensing record",
    regulatory_hint: "Every unit that left the shelf: product, batch, expiry, branch and time.",
    audit: "Activity log",
    audit_hint: "Every change in the system and who made it, in time order.",
    importer: "Import from a file",
    importer_hint: "Load products and stock from a prepared file.",
    download: "Download",
    open: "Open",
    backup: "Full backup",
    backup_hint: "A copy of the whole pharmacy's data, without passwords.",
    auto: "Automatic copy",
    off: "Off",
    h: ["Every 6 hours", "Every 12 hours", "Every day", "Every week"],
    now: "Back up now",
    busy: "Preparing",
    last: "Last copy",
    never: "None yet",
    ok: "Done",
    failed: "Failed - try again",
    failed_now: "The backup could not be taken.",
    keep: "The file lands on this device, so keep it somewhere safe.",
    restore: "Restoring",
    restore_text: "A backup is put back on the server by support; it is not done from inside the app.",
    device: "Device",
    online: "Online now",
    offline: "Offline - work continues and syncs on its own",
    queue: "Waiting to be sent",
    queue_hint: "Nothing is waiting",
    refused: "Refused sales",
    storage: "Stored on this device",
    storage_hint: "The browser does not report the space",
    of: "of",
    this_device: "The device in your hand",
    copy: "Copy",
    copied: "Copied",
    copy_fail: "Could not copy",
    queue_zero: "Nothing waiting",
    queue_some: "On its way to the server",
    storage_free: "Free",
  },
} as const;

function Icon({ name }: { name: "file" | "list" | "upload" | "copy" }) {
  const paths: Record<string, string> = {
    file: "M6 3.5h7l5 5v12H6z M13 3.5v5h5",
    list: "M8 7h11 M8 12h11 M8 17h11 M4 7h.01 M4 12h.01 M4 17h.01",
    upload: "M12 16V5 M7.5 9.5 12 5l4.5 4.5 M5 19h14",
    copy: "M8 8h11v11H8z M5 16V5h11",
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-[18px] w-[18px]">
      <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DataSafetySection({ locale, canBackup }: { locale: Locale; canBackup: boolean }) {
  const text = TEXT[locale];
  const [device, setDevice] = useState<{ online: boolean; pending: number; refused: number; storage: { used: number; quota: number } | null; id: string }>(
    { online: true, pending: 0, refused: 0, storage: null, id: "" },
  );
  const [hours, setHours] = useState(0);
  const [last, setLast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState<"idle" | "done" | "no">("idle");

  useEffect(() => {
    let alive = true;
    const read = async () => {
      const pending = await pendingCount().catch(() => 0);
      const refused = (await failedSales().catch(() => [])).length;
      const storage = navigator.storage?.estimate ? await navigator.storage.estimate().catch(() => null) : null;
      if (!alive) return;
      setDevice({ online: navigator.onLine, pending, refused, storage: storage ? { used: storage.usage ?? 0, quota: storage.quota ?? 0 } : null, id: deviceId() });
      setHours(Number(localStorage.getItem(BACKUP_HOURS) ?? 0));
      setLast(localStorage.getItem(BACKUP_LAST));
    };
    read();
    const id = window.setInterval(read, 5000);
    window.addEventListener("online", read);
    window.addEventListener("offline", read);
    window.addEventListener("pharma:sync", read);
    window.addEventListener("pharma:backup", read);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.removeEventListener("online", read);
      window.removeEventListener("offline", read);
      window.removeEventListener("pharma:sync", read);
      window.removeEventListener("pharma:backup", read);
    };
  }, []);

  // A quota of 10 244 MB read backwards on an Arabic line; it is said in GB and kept LTR so the
  // number and its unit never swap places.
  const mb = (n: number) =>
    n >= 1073741824 ? `${(n / 1073741824).toFixed(1).replace(/\.0$/, "")} GB` : `${(n / 1048576).toFixed(n > 10485760 ? 0 : 1)} MB`;
  const share = (used: number, quota: number) => {
    const pct = quota > 0 ? (used / quota) * 100 : 0;
    return pct > 0 && pct < 1 ? "<1%" : `${Math.min(100, Math.round(pct))}%`;
  };
  const when = (iso: string) => new Date(iso).toLocaleString(locale === "ar" ? "ar-EG" : "en-GB", { dateStyle: "short", timeStyle: "short" });

  async function now() {
    setBusy(true);
    const ok = await downloadBackup();
    setFailed(!ok);
    setBusy(false);
  }

  return (
    <section className="mb-4 pb-[calc(88px+24px)] sm:pb-0" data-testid="data-panel">
      <header className="mb-2 flex items-end justify-between gap-2 border-b border-line pb-2">
        <div>
          <h2 className="h3">{text.title}</h2>
          <p className="mt-0.5 text-xs text-muted">{text.sub}</p>
        </div>
        <span className={`badge-${device.online ? "ok" : "warn"}`} data-testid="data-sync-state">
          {device.online ? text.online : text.offline}
        </span>
      </header>

      <div className="card overflow-hidden p-0">
        <div className="border-b border-line px-3 py-2.5">
          <h3 className="text-[13px] font-bold text-ink">{text.files}</h3>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{text.files_hint}</p>
        </div>
        <ul className="divide-y divide-line">
          {[
            { icon: "file" as const, title: text.regulatory, hint: text.regulatory_hint, href: "/api/export/regulatory", action: text.download, test: "data-export-regulatory" },
            { icon: "list" as const, title: text.audit, hint: text.audit_hint, href: "/api/export/audit", action: text.download, test: "data-export-audit" },
            { icon: "upload" as const, title: text.importer, hint: text.importer_hint, href: `/${locale}/import`, action: text.open, test: "data-import-link", internal: true },
          ].map((row) => (
            <li key={row.test} className="flex items-center gap-3 px-3 py-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Icon name={row.icon} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-ink">{row.title}</span>
                <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">{row.hint}</span>
              </span>
              {row.internal ? (
                <Link className="btn-ghost btn-sm shrink-0" href={row.href} data-testid={row.test}>{row.action}</Link>
              ) : (
                <a className="btn-ghost btn-sm shrink-0" href={row.href} data-testid={row.test}>{row.action}</a>
              )}
            </li>
          ))}
        </ul>
      </div>

      {canBackup ? (
        <div className="card mt-3 p-3" data-testid="backup-panel">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet/10 text-violet"><Icon name="copy" /></span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[13px] font-bold text-ink">{text.backup}</h3>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{text.backup_hint}</p>
            </div>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/40 px-3 py-2">
              <span className="text-[12px] font-medium text-ink">{text.auto}</span>
              <select className="input w-auto" value={hours} data-testid="backup-interval"
                      onChange={(e) => { localStorage.setItem(BACKUP_HOURS, e.target.value); setHours(Number(e.target.value)); }}>
                <option value={0}>{text.off}</option>
                {HOURS.map((h, i) => <option key={h} value={h}>{text.h[i]}</option>)}
              </select>
            </label>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/40 px-3 py-2">
              <span className="text-[12px] font-medium text-ink">{text.last}</span>
              <span className="text-[12px] font-semibold tabular-nums text-ink" data-testid="backup-last">
                {last ? `${when(last)} · ${failed ? text.failed : text.ok}` : text.never}
              </span>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-muted">{text.keep}</p>
            <button type="button" className="btn-primary btn-sm" onClick={now} disabled={busy} data-testid="backup-now">
              {busy ? text.busy : text.now}
            </button>
          </div>
          {failed ? <p className="mt-1 text-[11.5px] font-semibold text-danger" role="alert">{text.failed_now}</p> : null}

          <div className="mt-3 flex items-start gap-2 rounded-xl border border-line px-3 py-2">
            <span className="mt-0.5 text-muted"><Icon name="file" /></span>
            <p className="text-[11.5px] leading-relaxed text-muted">
              <b className="font-semibold text-ink">{text.restore}:</b> {text.restore_text}
            </p>
          </div>
        </div>
      ) : null}

      {/* This device, as one card: who it is, what is waiting to leave it, and how much of the
          browser's own storage it holds. The figures read themselves out every few seconds; the
          meter and the dot move when they change, so a device that is behind is visible at a
          glance rather than found in a list of numbers. */}
      <div className="mt-3 overflow-hidden rounded-xl border border-line" data-testid="data-device">
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" />
            </svg>
            <span className={`absolute -bottom-0.5 -left-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${device.online ? "bg-accent" : "bg-muted"}`} aria-hidden />
            {device.online ? <span className="absolute -bottom-0.5 -left-0.5 h-2.5 w-2.5 animate-ping rounded-full bg-accent/60" aria-hidden /> : null}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-ink">{text.this_device}</div>
            <div className="truncate font-mono text-[11px] text-muted" dir="ltr">{device.id || "—"}</div>
          </div>
          <button type="button"
                  className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${copied === "done" ? "text-accent" : copied === "no" ? "text-danger" : "text-muted hover:bg-surface-2 hover:text-ink"}`}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(device.id);
                      setCopied("done");
                    } catch {
                      setCopied("no");
                    }
                    window.setTimeout(() => setCopied("idle"), 1800);
                  }}>
            {copied === "done" ? text.copied : copied === "no" ? text.copy_fail : text.copy}
          </button>
        </div>

        <div className="grid grid-cols-3 divide-x divide-line border-t border-line text-center rtl:divide-x-reverse">
          <div className="px-2 py-2" data-testid="data-queue">
            <div className="text-[11px] font-medium text-muted">{text.queue}</div>
            <div className="mt-0.5 flex items-baseline justify-center gap-1">
              <span className={`text-[17px] font-bold tabular-nums ${device.pending ? "text-accent" : "text-ink"}`} dir="ltr">{device.pending}</span>
            </div>
            <div className="truncate text-[10.5px] text-muted">{device.pending ? text.queue_some : text.queue_zero}</div>
          </div>
          <div className="px-2 py-2">
            <div className="text-[11px] font-medium text-muted">{text.refused}</div>
            <div className="mt-0.5 flex items-baseline justify-center gap-1">
              <span className={`text-[17px] font-bold tabular-nums ${device.refused ? "text-danger" : "text-ink"}`} dir="ltr">{device.refused}</span>
            </div>
            <div className="truncate text-[10.5px] text-muted">{device.refused ? text.refused : "—"}</div>
          </div>
          <div className="px-2 py-2" data-testid="data-storage">
            <div className="text-[11px] font-medium text-muted">{text.storage}</div>
            <div className="mt-0.5 flex items-baseline justify-center gap-1">
              <span className="text-[17px] font-bold tabular-nums text-ink" dir="ltr">{device.storage ? mb(device.storage.used) : "—"}</span>
            </div>
            <div className="truncate text-[10.5px] text-muted">
              {device.storage && device.storage.quota > 0 ? (
                <>{text.of} <span dir="ltr" className="tabular-nums">{mb(device.storage.quota)}</span></>
              ) : (
                text.storage_hint
              )}
            </div>
          </div>
        </div>

        {device.storage && device.storage.quota > 0 ? (
          <div className="border-t border-line px-3 py-2">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar"
                 aria-valuemin={0} aria-valuemax={100}
                 aria-valuenow={Math.min(100, Math.round((device.storage.used / device.storage.quota) * 100))}>
              <div className="h-full rounded-full bg-gradient-to-r from-accent to-accent/60 transition-[width] duration-700 ease-out"
                   style={{ width: `${Math.min(100, Math.max(1.5, (device.storage.used / device.storage.quota) * 100))}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[10.5px] text-muted">
              <span dir="ltr" className="tabular-nums">{share(device.storage.used, device.storage.quota)}</span>
              <span>{text.storage_free} <span dir="ltr" className="tabular-nums">{mb(Math.max(0, device.storage.quota - device.storage.used))}</span></span>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
