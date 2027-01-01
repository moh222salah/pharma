"use client";

import { orgKey } from "@/lib/tenant-storage";
import { useEffect, useState } from "react";
import { BACKUP_FAILED, BACKUP_HOURS, BACKUP_LAST, downloadBackup } from "@/lib/backup-client";

/** Runs the owner's chosen interval while the app is open on his device. A closed app runs
    nothing; the next opening takes the overdue copy. */
export function BackupScheduler({ locale }: { locale: "ar" | "en" }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let busy = false;
    const due = async () => {
      const hours = Number(localStorage.getItem(orgKey(BACKUP_HOURS)) ?? 0);
      if (!hours || busy || !navigator.onLine) return;
      const last = Date.parse(localStorage.getItem(orgKey(BACKUP_LAST)) ?? "") || 0;
      const tried = Date.parse(localStorage.getItem(orgKey(BACKUP_FAILED)) ?? "") || 0;
      // A failed copy waits an hour before the next try.
      if (Date.now() - last < hours * 3_600_000 || Date.now() - tried < 3_600_000) return;
      busy = true;
      // Two open tabs must not both take the copy.
      const run = () => downloadBackup().then(() => undefined);
      if (navigator.locks) await navigator.locks.request("pharma-backup", { ifAvailable: true }, async (lock) => { if (lock) await run(); });
      else await run();
      busy = false;
    };
    const show = () => setFailed(Boolean(localStorage.getItem(orgKey(BACKUP_FAILED))));
    window.addEventListener("pharma:backup", show);
    const first = window.setTimeout(due, 5000);
    const id = window.setInterval(due, 60_000);
    show();
    return () => {
      window.removeEventListener("pharma:backup", show);
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  if (!failed) return null;
  return (
    <div className="no-print rounded-xl bg-danger/10 px-3 py-2 text-xs font-semibold text-danger md:col-span-2" role="alert">
      {locale === "ar" ? "لم تكتمل النسخة الاحتياطية. ستتم المحاولة مرة أخرى، أو خذها يدويًا من الإعدادات." : "The backup did not complete. It will be retried, or take it from Settings."}
    </div>
  );
}
