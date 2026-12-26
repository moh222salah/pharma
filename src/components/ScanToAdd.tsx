"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CameraScan } from "./CameraScan";
import { cleanScan, scanCheck, scanVariants } from "@/lib/scan";
import { t, type Locale } from "@/lib/i18n";

type Code = { code: string; sku: string; name: string };

/** A scan on the items screen has to end somewhere sensible, so it ends in one of two places and
    nowhere else: a code the shop already carries opens that item, a code it does not opens the
    new-item form with the code filled in. It never guesses a name or a price, and it never lets a
    second row be created for a barcode that already exists. The same handler serves the camera and
    a wedge scanner, because a scanner is only a keyboard that types fast. */
export function ScanToAdd({ locale, codes }: { locale: Locale; codes: Code[] }) {
  const [scanning, setScanning] = useState(false);
  const [note, setNote] = useState<{ kind: "found" | "new"; text: string } | null>(null);
  // A read whose check digit does not add up is held here instead of being sent to the form:
  // a corrupt code saved as a barcode would bind the shop's stock to nothing.
  const [suspect, setSuspect] = useState<string | null>(null);
  // The card a scan opens can be a page below the buttons, so the answer travels with the eye:
  // it sits above the bottom bar for a few seconds instead of scrolling out of sight.
  const noteTimer = useRef<number | undefined>(undefined);
  const say = useCallback((n: { kind: "found" | "new"; text: string }) => {
    setNote(n);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 5000);
  }, []);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);
  const byCode = useRef(new Map<string, Code>());
  useEffect(() => {
    const m = new Map<string, Code>();
    for (const c of codes) {
      if (c.code) m.set(c.code.trim().toLowerCase(), c);
      if (c.sku) m.set(c.sku.trim().toLowerCase(), c);
    }
    byCode.current = m;
  }, [codes]);

  const goNew = useCallback((code: string) => {
    say({ kind: "new", text: `${t(locale, "scan_new_item")}: ${code}` });
    window.dispatchEvent(new CustomEvent("pharma:new-product", { detail: { barcode: code } }));
  }, [locale, say]);

  const handle = useCallback((raw: string) => {
    // The code is kept exactly as the pack prints it. Only the lookup tries the neighbouring
    // forms, because a carton bar carries a packaging digit its shelf item does not.
    const code = cleanScan(raw);
    if (!code) return;
    let hit: Code | undefined;
    for (const form of scanVariants(code)) {
      hit = byCode.current.get(form.toLowerCase());
      if (hit) break;
    }
    if (hit) {
      const card = document.querySelector<HTMLElement>(`[data-testid="catalogue-card-${CSS.escape(hit.sku)}"]`);
      if (card) {
        card.scrollIntoView({ block: "center", behavior: "smooth" });
        card.classList.add("is-scanned");
        window.setTimeout(() => card.classList.remove("is-scanned"), 1600);
        const edit = card.querySelector<HTMLButtonElement>(`[data-testid="catalogue-edit-${CSS.escape(hit.sku)}"]`);
        if (edit && !edit.disabled) window.setTimeout(() => edit.click(), 260);
      }
      setSuspect(null);
      say({ kind: "found", text: `${t(locale, "scan_found")}: ${hit.name}` });
      return;
    }
    if (scanCheck(code) === "suspect") { setSuspect(code); setNote(null); return; }
    setSuspect(null);
    goNew(code);
  }, [goNew, locale, say]);

  // A wedge scanner types the code and presses Enter. Only a fast burst counts, and never while
  // the shop is typing in a field of its own.
  useEffect(() => {
    let buf = "";
    let last = 0;
    let timer: number | undefined;
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const tag = (el?.tagName ?? "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || el?.isContentEditable) return;
      if (e.key === "Enter") {
        if (buf.length >= 4) { const code = buf; buf = ""; e.preventDefault(); handle(code); }
        return;
      }
      if (e.key.length !== 1) return;
      const now = Date.now();
      if (now - last > 320) buf = "";
      last = now;
      buf += e.key;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { if (buf.length >= 6) { const code = buf; buf = ""; handle(code); } }, 260);
    }
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); window.clearTimeout(timer); };
  }, [handle]);

  return (
    <>
      <button type="button" className="btn-ghost btn-sm" onClick={() => setScanning(true)} data-testid="products-scan-open">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
          <path d="M4 6v12M7.5 6v12M11 6v12M14.5 6v12M18 6v12M20.5 6v12" />
        </svg>
        {t(locale, "scan_title")}
      </button>
      {note ? (
        <p role="status" data-testid="products-scan-note"
           className={`scan-note ${note.kind === "found" ? "is-found" : "is-new"}`}>{note.text}</p>
      ) : null}
      {suspect ? (
        <div role="alert" data-testid="products-scan-suspect" className="scan-note is-new">
          <p>
            {locale === "ar"
              ? `القراءة ناقصة: \u2066${suspect}\u2067 — ${suspect.length} رقم، ورقم التحقق لا يطابق. امسح العلبة مرة أخرى.`
              : `Incomplete read: ${suspect} — ${suspect.length} digits, and the check digit does not match. Scan the pack again.`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn-primary btn-sm" data-testid="scan-suspect-retry"
                    onClick={() => { setSuspect(null); setScanning(true); }}>
              {locale === "ar" ? "أعد المسح" : "Scan again"}
            </button>
            <button type="button" className="btn-ghost btn-sm" data-testid="scan-suspect-keep"
                    onClick={() => { const c = suspect; setSuspect(null); goNew(c); }}>
              {locale === "ar" ? "استخدمه كما هو" : "Use as read"}
            </button>
          </div>
        </div>
      ) : null}
      {scanning ? <CameraScan locale={locale} onClose={() => setScanning(false)} onCode={(c) => { setScanning(false); handle(c); }} /> : null}
    </>
  );
}
