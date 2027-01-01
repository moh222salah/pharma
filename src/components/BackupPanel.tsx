"use client";

import { orgKey } from "@/lib/tenant-storage";
import { useEffect, useState } from "react";
import { BACKUP_HOURS, BACKUP_LAST, downloadBackup } from "@/lib/backup-client";

const TEXT = {
  ar: {
    title: "النسخ الاحتياطي الكامل", every: "نسخة تلقائية كل", now: "أخذ نسخة الآن", busy: "جارٍ التجهيز", last: "آخر نسخة", never: "لا توجد بعد",
    failed: "تعذّر أخذ النسخة.", note: "تعمل التلقائية أثناء فتح السيستم على هذا الجهاز، وتُحفظ في مجلد التنزيلات. الملف يحتوي على بيانات الصيدلية كلها دون كلمات المرور، فاحفظه في مكان آمن.",
    off: "إيقاف", h: ["6 ساعات", "12 ساعة", "يوم", "أسبوع"],
  },
  en: {
    title: "Full backup", every: "Automatic copy every", now: "Back up now", busy: "Preparing", last: "Last copy", never: "None yet",
    failed: "The backup could not be taken.", note: "Automatic copies run while the app is open on this device and land in Downloads. The file holds all the pharmacy's data without passwords, so keep it somewhere safe.",
    off: "Off", h: ["6 hours", "12 hours", "Day", "Week"],
  },
};
const HOURS = [6, 12, 24, 168];

export function BackupPanel({ locale }: { locale: "ar" | "en" }) {
  const text = TEXT[locale];
  const [hours, setHours] = useState(0);
  const [last, setLast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const read = () => { setHours(Number(localStorage.getItem(orgKey(BACKUP_HOURS)) ?? 0)); setLast(localStorage.getItem(orgKey(BACKUP_LAST))); };
    read();
    window.addEventListener("pharma:backup", read);
    return () => window.removeEventListener("pharma:backup", read);
  }, []);

  async function now() {
    setBusy(true);
    setFailed(!(await downloadBackup()));
    setBusy(false);
  }

  return (
    <section className="card mb-4 p-4" data-testid="backup-panel">
      <h2 className="mb-3 text-sm font-semibold">{text.title}</h2>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          {text.every}
          <select className="input w-auto" value={hours} data-testid="backup-interval"
                  onChange={(e) => { localStorage.setItem(orgKey(BACKUP_HOURS), e.target.value); setHours(Number(e.target.value)); }}>
            <option value={0}>{text.off}</option>
            {HOURS.map((h, i) => <option key={h} value={h}>{text.h[i]}</option>)}
          </select>
        </label>
        <button type="button" className="btn-primary btn-sm" onClick={now} disabled={busy} data-testid="backup-now">
          {busy ? text.busy : text.now}
        </button>
      </div>
      <p className="mt-2 text-xs opacity-75">{text.last}: {last ? new Date(last).toLocaleString(locale === "ar" ? "ar-EG" : "en-GB") : text.never}</p>
      {failed ? <p className="mt-1 text-xs font-semibold text-danger" role="alert">{text.failed}</p> : null}
      <p className="mt-2 text-xs leading-relaxed opacity-75">{text.note}</p>
    </section>
  );
}
