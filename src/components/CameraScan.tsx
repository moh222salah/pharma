"use client";

import { useEffect, useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";

/** The camera reads a barcode and hands the code back. It never talks to the server: the catalogue
    is already on the device, so a scan works with the line down, which is the whole point of the
    till. Native BarcodeDetector first where the browser has it, @zxing/library everywhere else. */
export function CameraScan({ locale, onClose, onCode }: {
  locale: Locale; onClose: () => void; onCode: (code: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const codeRef = useRef(onCode);
  codeRef.current = onCode;
  const [state, setState] = useState<"starting" | "live" | "denied" | "nocamera" | "error">("starting");

  useEffect(() => {
    let cancelled = false;
    let stopDetector: (() => void) | null = null;
    let reader: { reset?: () => void } | null = null;

    (async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setState("nocamera");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } }, audio: false,
        });
        if (cancelled) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setState("live");

        const w = window as unknown as { BarcodeDetector?: any };
        if (w.BarcodeDetector) {
          try {
            const supported: string[] = (await w.BarcodeDetector.getSupportedFormats?.()) ?? [];
            const wanted = ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "itf", "qr_code"]
              .filter((f) => supported.includes(f));
            const detector = new w.BarcodeDetector(wanted.length ? { formats: wanted } : undefined);
            let stop = false;
            let frame = 0;
            const tick = async () => {
              if (stop || cancelled) return;
              try {
                const found = await detector.detect(video);
                const code = found?.[0]?.rawValue;
                if (code) { stop = true; codeRef.current(String(code)); return; }
              } catch { /* a frame that will not decode is not an error */ }
              frame = requestAnimationFrame(tick);
            };
            frame = requestAnimationFrame(tick);
            stopDetector = () => { stop = true; cancelAnimationFrame(frame); };
          } catch { /* fall through to the library below */ }
        }

        if (!stopDetector) {
          const { BrowserMultiFormatReader } = await import("@zxing/library");
          const zx = new BrowserMultiFormatReader() as unknown as {
            decodeFromVideoElement: (el: HTMLVideoElement, cb: (r: any) => void) => Promise<void>;
            reset?: () => void;
          };
          reader = zx;
          await zx.decodeFromVideoElement(video as HTMLVideoElement, (result: any) => {
            const code = result?.getText?.();
            if (code) codeRef.current(String(code));
          });
        }
      } catch (err) {
        const name = (err as { name?: string })?.name ?? "";
        if (name === "NotAllowedError" || name === "SecurityError") setState("denied");
        else if (name === "NotFoundError" || name === "OverconstrainedError" || name === "NotReadableError") setState("nocamera");
        else setState("error");
      }
    })();

    return () => {
      cancelled = true;
      stopDetector?.();
      try { reader?.reset?.(); } catch { /* already stopped */ }
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const failed = state === "denied" || state === "nocamera" || state === "error";
  const message = state === "denied" ? t(locale, "scan_denied")
    : state === "nocamera" ? t(locale, "scan_no_camera")
    : state === "error" ? t(locale, "scan_error") : "";

  return (
    <>
      <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label={t(locale, "scan_title")} data-testid="scan-sheet"
           className="pop-in fixed inset-x-3 bottom-3 z-[61] mx-auto max-w-md rounded-3xl border border-line bg-surface p-3 shadow-pop sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:w-[26rem] sm:-translate-y-1/2">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="h2">{t(locale, "scan_title")}</h2>
          <button type="button" onClick={onClose} data-testid="scan-close" aria-label={t(locale, "scan_close")}
                  className="grid h-11 w-11 place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-black" style={{ aspectRatio: "4 / 3" }}>
          <video ref={videoRef} muted playsInline className="h-full w-full object-cover" data-testid="scan-video" />
          {!failed ? (
            <div aria-hidden className="pointer-events-none absolute inset-6 rounded-xl border-2 border-white/70">
              <span className="scan-line" />
            </div>
          ) : null}
          {failed ? (
            <div className="absolute inset-0 grid place-items-center p-4 text-center">
              <p className="text-sm text-white/90">{message}</p>
            </div>
          ) : null}
        </div>

        <p className="mt-2 text-center text-xs text-muted">{t(locale, "scan_sheet_hint")}</p>
        {failed ? (
          <button type="button" onClick={onClose} data-testid="scan-search-instead" className="btn-primary mt-2 w-full">
            {t(locale, "scan_search_instead")}
          </button>
        ) : null}
      </div>
    </>
  );
}
