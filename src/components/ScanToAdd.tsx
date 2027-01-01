"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CameraScan } from "./CameraScan";
import { cleanScan, scanCheck, scanVariants } from "@/lib/scan";
import { isWedgeBurst, wedgeCharacter } from "@/lib/barcode-wedge";
import { t, type Locale } from "@/lib/i18n";

export type ScanCode = {
  code: string; sku: string; name: string; latin?: string; priceText?: string;
  stock?: number | null; category?: string | null;
};

/** A scan on the items screen ends in one of three places and nowhere else: a code the shop already
    carries opens that item in front of the shop, a code that fails its check digit is refused with a
    way to read it again, and a code the shop does not carry opens the new-item form with the code in
    it. It never guesses a name or a price, and it never lets a second row be created for a barcode
    that already exists. The same handler serves the camera and a wedge scanner, because a scanner is
    only a keyboard that types fast. */
export function ScanToAdd({ locale, codes }: { locale: Locale; codes: ScanCode[] }) {
  const [scanning, setScanning] = useState(false);
  const [startManual, setStartManual] = useState(false);
  const [note, setNote] = useState<{ kind: "new"; text: string } | null>(null);
  const [found, setFound] = useState<ScanCode | null>(null);
  // A read whose check digit does not add up is held here instead of being sent to the form:
  // a corrupt code saved as a barcode would bind the shop's stock to nothing.
  const noteTimer = useRef<number | undefined>(undefined);
  const say = useCallback((n: { kind: "new"; text: string }) => {
    setNote(n);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 5000);
  }, []);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);
  const byCode = useRef(new Map<string, ScanCode>());
  useEffect(() => {
    const m = new Map<string, ScanCode>();
    for (const c of codes) {
      if (c.code) m.set(c.code.trim().toLowerCase(), c);
      if (c.sku) m.set(c.sku.trim().toLowerCase(), c);
    }
    byCode.current = m;
  }, [codes]);

  const goNew = useCallback((code: string, manual: boolean, suspect = false) => {
    setFound(null);
    say({ kind: "new", text: `${t(locale, "scan_new_item")}: ${code}` });
    window.dispatchEvent(new CustomEvent("pharma:new-product", { detail: { barcode: code, manual, suspect } }));
  }, [locale, say]);

  const handle = useCallback((raw: string, manual = false) => {
    // The code is kept exactly as the pack prints it. Only the lookup tries the neighbouring
    // forms, because a carton bar carries a packaging digit its shelf item does not.
    const code = cleanScan(raw);
    if (!code) return;
    let hit: ScanCode | undefined;
    for (const form of scanVariants(code)) {
      hit = byCode.current.get(form.toLowerCase());
      if (hit) break;
    }
    if (hit) {
      setNote(null);
      setFound(hit);
      window.dispatchEvent(new CustomEvent("pharma:close-product-form"));
      return;
    }
    // A code the shop does not carry opens the form with the code in it, whatever its check digit
    // says. The doubt is carried into the form as a visible note rather than stopping the shop at
    // the shelf with a pack in its hand.
    goNew(code, manual, scanCheck(code) === "suspect" && !manual);
  }, [goNew]);

  // Keyboard-wedge scanners work globally and inside the product barcode field only.
  useEffect(() => {
    const state = { buffer: "", startedAt: 0, last: 0, maxGap: 0 };
    function reset() { state.buffer = ""; state.startedAt = 0; state.last = 0; state.maxGap = 0; }
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const tag = (el?.tagName ?? "").toLowerCase();
      const barcodeField = el?.matches('[data-testid="product-barcode-input"]') ?? false;
      if ((tag === "input" || tag === "textarea" || tag === "select") && !barcodeField) return;
      if (el?.isContentEditable) return;
      const now = performance.now();
      const gap = state.last ? now - state.last : 0;
      const char = wedgeCharacter(e);
      if (char !== null && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!state.buffer || gap > 85) { state.buffer = char; state.startedAt = now; state.maxGap = 0; }
        else { state.buffer += char; state.maxGap = Math.max(state.maxGap, gap); }
        state.last = now;
        if (!barcodeField) e.preventDefault();
        return;
      }
      if (e.key === "Enter" || e.code === "NumpadEnter") {
        const code = state.buffer;
        const burst = isWedgeBurst({ length: code.length, startedAt: state.startedAt, endedAt: now, maxGap: state.maxGap });
        reset();
        if (burst) { e.preventDefault(); e.stopImmediatePropagation(); handle(code); }
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [handle]);

  const ar = locale === "ar";
  return (
    <>
      <button type="button" className="btn-ghost btn-sm" onClick={() => { setStartManual(false); setScanning(true); }} data-testid="products-scan-open">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
          <path d="M4 6v12M7.5 6v12M11 6v12M14.5 6v12M18 6v12M20.5 6v12" />
        </svg>
        {t(locale, "scan_title")}
      </button>

      {note ? <p role="status" data-testid="products-scan-note" className="scan-note is-new">{note.text}</p> : null}

      {found ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/40 p-0 sm:p-4" role="dialog" aria-modal="true"
             aria-label={found.name} data-testid="scan-item-sheet"
             onClick={(e) => { if (e.target === e.currentTarget) setFound(null); }}>
          <div className="w-full max-w-md rounded-t-3xl bg-surface p-4 shadow-pop sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-muted">{t(locale, "scan_found")}</p>
                <h2 className="mt-0.5 line-clamp-2 text-lg font-bold leading-tight text-ink">{found.name}</h2>
                {found.latin ? <p className="mt-0.5 truncate text-xs text-muted" dir="ltr">{found.latin}</p> : null}
              </div>
              <button type="button" className="btn-ghost btn-sm shrink-0" onClick={() => setFound(null)} data-testid="scan-item-close">
                {ar ? "إغلاق" : "Close"}
              </button>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-canvas px-3 py-2">
                <dt className="text-[11px] text-muted">{t(locale, "barcode")}</dt>
                <dd className="font-semibold tabular-nums text-ink" dir="ltr">{found.code || "—"}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2">
                <dt className="text-[11px] text-muted">{ar ? "الكود" : "Code"}</dt>
                <dd className="font-semibold text-ink" dir="ltr">{found.sku}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2">
                <dt className="text-[11px] text-muted">{t(locale, "price")}</dt>
                <dd className="font-semibold text-ink">{found.priceText && found.priceText !== "—" ? found.priceText : t(locale, "price_needs_your_price")}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2">
                <dt className="text-[11px] text-muted">{t(locale, "available_short")}</dt>
                <dd className="font-semibold text-ink">
                  {found.stock == null || Number(found.stock) <= 0 ? t(locale, "out_of_stock") : String(found.stock)}
                </dd>
              </div>
              {found.category ? (
                <div className="col-span-2 rounded-xl bg-canvas px-3 py-2">
                  <dt className="text-[11px] text-muted">{t(locale, "category")}</dt>
                  <dd className="font-semibold text-ink">{found.category}</dd>
                </div>
              ) : null}
            </dl>
            <a className="btn-primary mt-3 flex h-11 w-full items-center justify-center"
               href={`/${locale}/stock?focus=${encodeURIComponent(found.name)}`}>{t(locale, "file")}</a>
          </div>
        </div>
      ) : null}

      {scanning ? (
        <CameraScan locale={locale} startManual={startManual} onClose={() => setScanning(false)}
                    onCode={(c, source) => { setScanning(false); setStartManual(false); handle(c, source === "manual"); }} />
      ) : null}
    </>
  );
}
