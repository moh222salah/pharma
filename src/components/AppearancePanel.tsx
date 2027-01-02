"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t, type Locale } from "@/lib/i18n";
import { ACCENT_PRESETS, isHex } from "@/lib/theme";

/** The shop's colour. The control writes the stylesheet's accent token, so the buttons, links,
    chips and the till band retint from one stored value. */
export function AppearancePanel({ locale, initialAccent }: { locale: Locale; initialAccent: string }) {
  const ar = locale === "ar";
  const router = useRouter();
  const [accent, setAccent] = useState(initialAccent);
  const [hex, setHex] = useState(initialAccent);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);

  async function save() {
    setBusy(true); setNote(null);
    try {
      const res = await fetch("/api/settings/shop", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "theme", theme: { accent } }),
      });
      if (!res.ok) throw new Error();
      setNote({ kind: "ok", text: ar ? "تم الحفظ — التغيير ظاهر الآن" : "Saved - the change is live" });
      router.refresh();
    } catch {
      setNote({ kind: "bad", text: ar ? "تعذّر الحفظ" : "Could not save" });
    } finally { setBusy(false); }
  }

  return (
    <section className="card card-pad mb-4" data-testid="settings-theme">
      <h2 className="h2 mb-1">{ar ? "المظهر" : "Appearance"}</h2>
      <p className="mb-3 text-xs text-muted">{ar ? "اللون الأساسي يُعاد به تلوين النظام كله: الأزرار والروابط والشرائح وشريط الكاشير." : "The primary colour retints the whole system: buttons, links, chips and the till band."}</p>
      <div className="flex flex-wrap items-center gap-2">
        {ACCENT_PRESETS.map((preset) => (
          <button key={preset.hex} type="button" onClick={() => { setAccent(preset.hex); setHex(preset.hex); }}
                  aria-pressed={accent === preset.hex} title={ar ? preset.name_ar : preset.name_en}
                  data-testid={`settings-accent-${preset.hex.slice(1)}`}
                  className={`h-11 w-11 rounded-full ring-2 transition-transform active:scale-95 ${accent === preset.hex ? "ring-ink" : "ring-transparent"}`}
                  style={{ backgroundColor: preset.hex }} />
        ))}
        <input className="input h-11 w-28" dir="ltr" value={hex} onChange={(e) => { setHex(e.target.value); if (isHex(e.target.value)) setAccent(e.target.value); }}
               aria-label={ar ? "لون مخصص" : "Custom colour"} data-testid="settings-accent-hex" />
        <button type="button" className="btn-primary h-11 px-4" disabled={busy || !isHex(accent)}
                onClick={save} data-testid="settings-save-theme">
          {busy ? (ar ? "جارٍ الحفظ…" : "Saving…") : (ar ? "تطبيق اللون" : "Apply colour")}
        </button>
      </div>
      {note ? <p role="status" className={`mt-3 text-sm ${note.kind === "ok" ? "text-success" : "text-danger"}`}>{note.text}</p> : null}
    </section>
  );
}
