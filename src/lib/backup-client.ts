"use client";

import { orgKey } from "@/lib/tenant-storage";

export const BACKUP_HOURS = "pharma:backup-hours";
export const BACKUP_LAST = "pharma:backup-last";
export const BACKUP_FAILED = "pharma:backup-failed";

/** Fetch the backup and hand it to the browser's downloads. Success means the whole file reached
    this device; where it is kept afterwards is the browser's download folder. */
export async function downloadBackup(): Promise<boolean> {
  try {
    const res = await fetch("/api/backup", { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "pharma-backup.jsonl.gz";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    localStorage.setItem(orgKey(BACKUP_LAST), new Date().toISOString());
    localStorage.removeItem(orgKey(BACKUP_FAILED));
    return true;
  } catch {
    try { localStorage.setItem(orgKey(BACKUP_FAILED), new Date().toISOString()); } catch {}
    return false;
  } finally {
    window.dispatchEvent(new Event("pharma:backup"));
  }
}
