"use client";

import { useMemo, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import { Icon } from "./Icon";

export type BranchRow = {
  id: string; code: string; name_ar: string; name_en: string;
  address: string | null; phone: string | null; phone_prints: boolean;
};
export type ReceiptForm = {
  header_ar: string; header_en: string; footer_ar: string; footer_en: string;
  show_address: boolean; show_phone: boolean;
};
type Landing = "today" | "pos";

/** Every switch on this screen is one of the owner's own decisions, so each one states what it
    does to the paper a customer leaves with, and the preview shows it as the till will print it. */
export function ShopSettingsPanel({
  locale, initialReceipt, initialLanding, branches, canEditBranches, activeBranchId,
}: {
  locale: Locale;
  initialReceipt: ReceiptForm;
  initialLanding: Landing;
  branches: BranchRow[];
  canEditBranches: boolean;
  activeBranchId: string | null;
}) {
  const [receipt, setReceipt] = useState<ReceiptForm>(initialReceipt);
  const [savedReceipt, setSavedReceipt] = useState<ReceiptForm>(initialReceipt);
  const [landing, setLanding] = useState<Landing>(initialLanding);
  const [rows, setRows] = useState<BranchRow[]>(branches);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(
    () => rows.find((b) => b.id === activeBranchId) ?? rows[0] ?? null,
    [rows, activeBranchId],
  );
  const dirty = JSON.stringify(receipt) !== JSON.stringify(savedReceipt);

  async function post(body: Record<string, unknown>, key: string) {
    setBusy(key); setNote(null); setError(null);
    try {
      const res = await fetch("/api/settings/shop", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) { setError(t(locale, "error_generic")); return null; }
      setNote(t(locale, "settings_saved"));
      return json;
    } catch {
      setError(t(locale, "error_generic"));
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function saveReceipt() {
    const json = await post({ action: "receipt", receipt }, "receipt");
    if (json?.receipt) { setReceipt(json.receipt); setSavedReceipt(json.receipt); }
  }

  async function saveLanding(mode: Landing) {
    const before = landing;
    setLanding(mode);
    const json = await post({ action: "landing", mode }, "landing");
    if (!json) setLanding(before);
  }

  async function saveBranch(row: BranchRow) {
    setBusy("branch:" + row.id); setNote(null); setError(null);
    try {
      const res = await fetch("/api/branches", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "contact", branch_id: row.id, address: row.address, phone: row.phone }),
      });
      const json = await res.json();
      if (!res.ok) { setError(t(locale, "error_generic")); return; }
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, address: json.address, phone: json.phone, phone_prints: digits(json.phone) >= 8 } : r)));
      setNote(t(locale, "settings_saved"));
    } catch {
      setError(t(locale, "error_generic"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-5 lg:items-start">
      <div className="grid min-w-0 gap-4 lg:col-span-3">
        <section className="card card-pad min-w-0" data-testid="settings-receipt">
          <div className="mb-3">
            <h2 className="h2">{t(locale, "settings_receipt_card")}</h2>
            <p className="text-xs text-muted">{t(locale, "settings_receipt_hint")}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t(locale, "settings_header")}>
              <input className="input" dir="rtl" value={receipt.header_ar} maxLength={60}
                     onChange={(e) => setReceipt({ ...receipt, header_ar: e.target.value })}
                     placeholder={locale === "ar" ? "صيدلية" : "Pharmacy"} data-testid="settings-header-ar" />
              <input className="input mt-2" dir="ltr" value={receipt.header_en} maxLength={60}
                     onChange={(e) => setReceipt({ ...receipt, header_en: e.target.value })}
                     placeholder="Pharmacy" data-testid="settings-header-en" />
            </Field>
            <Field label={t(locale, "settings_footer")}>
              <input className="input" dir="rtl" value={receipt.footer_ar} maxLength={120}
                     onChange={(e) => setReceipt({ ...receipt, footer_ar: e.target.value })}
                     placeholder="شكراً لتعاملكم معنا" data-testid="settings-footer-ar" />
              <input className="input mt-2" dir="ltr" value={receipt.footer_en} maxLength={120}
                     onChange={(e) => setReceipt({ ...receipt, footer_en: e.target.value })}
                     placeholder="Thank you" data-testid="settings-footer-en" />
            </Field>
          </div>

          <div className="mt-3 grid gap-2">
            <Toggle
              checked={receipt.show_address} onChange={(v) => setReceipt({ ...receipt, show_address: v })}
              label={t(locale, "settings_show_address")} hint={t(locale, "settings_show_address_hint")}
              testId="settings-show-address"
            />
            <Toggle
              checked={receipt.show_phone} onChange={(v) => setReceipt({ ...receipt, show_phone: v })}
              label={t(locale, "settings_show_phone")} hint={t(locale, "settings_show_phone_hint")}
              testId="settings-show-phone"
            />
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button className="btn-primary" onClick={saveReceipt} disabled={!dirty || busy === "receipt"} data-testid="settings-receipt-save">
              <Icon name="check" /> {t(locale, "settings_save")}
            </button>
            {dirty ? <span className="text-xs text-muted">{t(locale, "settings_unsaved")}</span> : null}
          </div>
        </section>

        <section className="card card-pad min-w-0" data-testid="settings-landing">
          <div className="mb-3">
            <h2 className="h2">{t(locale, "settings_landing_card")}</h2>
            <p className="text-xs text-muted">{t(locale, "settings_landing_hint")}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Choice active={landing === "today"} onClick={() => saveLanding("today")}
                    title={t(locale, "settings_landing_today")} hint={t(locale, "settings_landing_today_hint")}
                    icon="today" testId="settings-landing-today" />
            <Choice active={landing === "pos"} onClick={() => saveLanding("pos")}
                    title={t(locale, "settings_landing_pos")} hint={t(locale, "settings_landing_pos_hint")}
                    icon="pos" testId="settings-landing-pos" />
          </div>
          <p className="mt-2 text-[11px] text-muted">{t(locale, "settings_landing_note")}</p>
        </section>

        <section className="card card-pad min-w-0" data-testid="settings-branches">
          <div className="mb-3">
            <h2 className="h2">{t(locale, "settings_branch_card")}</h2>
            <p className="text-xs text-muted">{t(locale, "settings_branch_hint")}</p>
          </div>
          <div className="grid gap-2">
            {rows.map((row) => (
              <div key={row.id} className="rounded-2xl border border-line/70 p-3" data-testid={`settings-branch-${row.code}`}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="badge-muted" dir="ltr">{row.code}</span>
                  <span className="text-sm font-semibold">{locale === "ar" ? row.name_ar : (row.name_en || row.name_ar)}</span>
                  {receipt.show_phone ? (
                    row.phone_prints
                      ? <span className="badge-ok">{t(locale, "settings_phone_ok")}</span>
                      : <span className="badge-warn">{t(locale, "settings_phone_missing")}</span>
                  ) : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className="input" dir="auto" value={row.address ?? ""} maxLength={300}
                         aria-label={t(locale, "settings_branch_address")}
                         placeholder={t(locale, "settings_no_address")}
                         disabled={!canEditBranches}
                         onChange={(e) => setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, address: e.target.value } : r)))} />
                  <div className="flex gap-2">
                    <input className="input min-w-0 flex-1" dir="ltr" value={row.phone ?? ""} maxLength={40}
                           aria-label={t(locale, "settings_branch_phone")}
                           disabled={!canEditBranches}
                           onChange={(e) => setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, phone: e.target.value } : r)))} />
                    <button className="btn-ghost shrink-0" onClick={() => saveBranch(row)}
                            disabled={!canEditBranches || busy === "branch:" + row.id}
                            data-testid={`settings-branch-save-${row.code}`}>
                      {t(locale, "settings_save")}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {!canEditBranches ? <p className="mt-2 text-[11px] text-muted">{t(locale, "settings_read_only")}</p> : null}
        </section>
      </div>

      <div className="lg:col-span-2 lg:sticky lg:top-4">
        <section className="card card-pad min-w-0" data-testid="settings-preview">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="h2">{t(locale, "settings_preview")}</h2>
            <span className="text-[11px] text-muted">{t(locale, "settings_preview_hint")}</span>
          </div>
          <div className="receipt receipt-paper rounded-xl border border-dashed border-black/15 p-3">
            <div className="rc-head text-center">
              <div className="rc-name">{receipt.header_ar || receipt.header_en || (locale === "ar" ? "صيدلية" : "Pharmacy")}</div>
              <div className="rc-branch">{preview ? (locale === "ar" ? preview.name_ar : (preview.name_en || preview.name_ar)) : "—"}</div>
              {receipt.show_address ? (
                <div className="rc-contact">{preview?.address || t(locale, "settings_no_address")}</div>
              ) : null}
              {receipt.show_phone ? (
                <div className="rc-contact" dir="ltr">{preview?.phone_prints ? preview?.phone : "—"}</div>
              ) : null}
            </div>
            <div className="rc-rule" />
            <p className="text-[11px] text-muted">{t(locale, "settings_preview_rest")}</p>
            <div className="rc-rule" />
            <div className="rc-foot">{receipt.footer_ar || receipt.footer_en || (locale === "ar" ? "شكراً لتعاملكم معنا" : "Thank you")}</div>
          </div>
          {note ? <p className="mt-2 text-xs text-success" data-testid="settings-note">{note}</p> : null}
          {error ? <p className="mt-2 text-xs text-danger" data-testid="settings-error">{error}</p> : null}
        </section>
      </div>
    </div>
  );
}

function digits(value: string | null | undefined) {
  return (value ?? "").replace(/\D/g, "").length;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

function Toggle({ checked, onChange, label, hint, testId }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; hint: string; testId: string;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
            data-testid={testId}
            className="flex w-full items-start justify-between gap-3 rounded-2xl border border-line/70 bg-surface p-3 text-start transition-colors duration-200 hover:border-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs text-muted">{hint}</span>
      </span>
      <span aria-hidden className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-accent" : "bg-ink/15"}`}>
        <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200"
              style={{ insetInlineStart: checked ? 22 : 2 }} />
      </span>
    </button>
  );
}

function Choice({ active, onClick, title, hint, icon, testId }: {
  active: boolean; onClick: () => void; title: string; hint: string; icon: string; testId: string;
}) {
  return (
    <button type="button" onClick={onClick} data-testid={testId} aria-pressed={active}
            className={`flex min-h-11 w-full items-start gap-3 rounded-2xl border p-3 text-start transition-all duration-200 ${active ? "border-accent bg-accent-soft" : "border-line/70 hover:border-accent/40"}`}>
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${active ? "bg-accent text-white" : "bg-surface-2 text-muted"}`}>
        <Icon name={icon} className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block text-xs text-muted">{hint}</span>
      </span>
    </button>
  );
}
