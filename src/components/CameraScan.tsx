"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import { cleanScan, usableScan } from "@/lib/scan";

/* The capture sheet: the camera fills the screen, a wide window frames a 1D barcode, a cyan line
   travels inside it, and the controls a chemist needs sit at the bottom - torch, switch camera,
   close - with manual entry one tap away. A read never jumps silently: it buzzes, shows the code it
   read, then hands it to the caller. Continuous mode keeps the sheet open for the next item. */
type State = "starting" | "live" | "denied" | "nocamera" | "inuse" | "insecure" | "unsupported" | "error";

export function CameraScan({ locale, onClose, onCode, continuous: continuousDefault = false }: {
  locale: Locale; onClose: () => void; onCode: (code: string) => void; continuous?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const codeRef = useRef(onCode);
  codeRef.current = onCode;
  const [state, setState] = useState<State>("starting");
  const [torch, setTorch] = useState<{ on: boolean; available: boolean }>({ on: false, available: false });
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [read, setRead] = useState<string | null>(null);
  const [continuous, setContinuous] = useState(continuousDefault);
  const [retry, setRetry] = useState(0);
  const [manual, setManual] = useState(false);
  const [manualValue, setManualValue] = useState("");
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const readTimer = useRef<number | undefined>(undefined);

  const accept = useCallback((raw: unknown) => {
    const code = cleanScan(raw);
    if (!usableScan(code)) return;
    const now = Date.now();
    if (lastRef.current.code === code && now - lastRef.current.at < 1800) return;
    lastRef.current = { code, at: now };
    try { navigator.vibrate?.(35); } catch { /* a device without a motor is not an error */ }
    setRead(code);
    window.clearTimeout(readTimer.current);
    if (continuous) {
      readTimer.current = window.setTimeout(() => setRead(null), 900);
      codeRef.current(code);
    } else {
      readTimer.current = window.setTimeout(() => { codeRef.current(code); onClose(); }, 620);
    }
  }, [continuous, onClose]);

  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | null = null;

    (async () => {
      if (typeof window !== "undefined" && !window.isSecureContext) { setState("insecure"); return; }
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) { setState("unsupported"); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
        });
        if (cancelled) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0] as MediaStreamTrack & { getCapabilities?: () => any; applyConstraints?: (c: any) => Promise<void> };
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorch({ on: false, available: Boolean(caps.torch) });
        const video = videoRef.current;
        if (video) { video.srcObject = stream; await video.play().catch(() => {}); }
        setState("live");

        const w = window as unknown as { BarcodeDetector?: any };
        if (w.BarcodeDetector) {
          const supported: string[] = (await w.BarcodeDetector.getSupportedFormats?.()) ?? [];
          const wanted = ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "itf", "qr_code", "data_matrix"]
            .filter((f) => supported.includes(f));
          const detector = new w.BarcodeDetector(wanted.length ? { formats: wanted } : undefined);
          let stopFlag = false; let frame = 0;
          const tick = async () => {
            if (stopFlag || cancelled) return;
            try {
              const found = await detector.detect(video);
              const value = found?.[0]?.rawValue;
              if (value) accept(value);
            } catch { /* a frame that will not decode is not an error */ }
            frame = requestAnimationFrame(tick);
          };
          frame = requestAnimationFrame(tick);
          stop = () => { stopFlag = true; cancelAnimationFrame(frame); };
        }
        if (!stop) {
          const { BrowserMultiFormatReader } = await import("@zxing/library");
          const zx = new BrowserMultiFormatReader() as unknown as {
            decodeFromVideoElement: (el: HTMLVideoElement, cb: (r: any) => void) => Promise<void>;
            reset?: () => void;
          };
          await zx.decodeFromVideoElement(video as HTMLVideoElement, (result: any) => {
            const text = result?.getText?.();
            if (text) accept(text);
          });
          stop = () => { try { zx.reset?.(); } catch { /* already stopped */ } };
        }
      } catch (err) {
        const name = (err as { name?: string })?.name ?? "";
        if (name === "NotAllowedError" || name === "SecurityError") setState("denied");
        else if (name === "NotReadableError" || name === "AbortError") setState("inuse");
        else if (name === "NotFoundError" || name === "OverconstrainedError") setState("nocamera");
        else setState("error");
      }
    })();

    return () => {
      cancelled = true;
      try { stop?.(); } catch { /* already stopped */ }
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
      window.clearTimeout(readTimer.current);
    };
  }, [accept, facing, retry]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0] as MediaStreamTrack & { applyConstraints?: (c: any) => Promise<void> };
    if (!track?.applyConstraints) return;
    const next = !torch.on;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] } as any);
      setTorch((s) => ({ ...s, on: next }));
    } catch { setTorch((s) => ({ ...s, available: false })); }
  }

  const failed = state !== "live" && state !== "starting";
  const message = {
    denied: t(locale, "scan_denied"),
    nocamera: t(locale, "scan_no_camera"),
    inuse: t(locale, "scan_camera_busy"),
    insecure: t(locale, "scan_insecure"),
    unsupported: t(locale, "scan_unsupported"),
    error: t(locale, "scan_error"),
  }[state as Exclude<State, "live" | "starting">] ?? "";

  return (
    <div role="dialog" aria-modal="true" aria-label={t(locale, "scan_title")} data-testid="scan-sheet"
         className="fixed inset-0 z-[70] flex flex-col bg-[#050b16] text-white">
      <div className="flex items-center justify-between gap-2 px-4 pt-[max(12px,env(safe-area-inset-top))]">
        <h2 className="text-[15px] font-bold">{t(locale, "scan_title")}</h2>
        <button type="button" onClick={onClose} data-testid="scan-close" aria-label={t(locale, "scan_close")}
                className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" data-testid="scan-video" />
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,transparent_28%,#050b1699_78%)]" />
        {/* The window is wide and short: a 1D barcode is a line, not a square. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-[7%] top-1/2 h-[26%] -translate-y-1/2" data-testid="scan-window">
          <span className="scan-corner tl" /><span className="scan-corner tr" />
          <span className="scan-corner bl" /><span className="scan-corner br" />
          <span className="scan-laser" />
        </div>
        {read ? (
          <div className="absolute inset-x-0 bottom-6 flex justify-center px-6" data-testid="scan-read">
            <div className="rounded-2xl bg-teal-500/95 px-4 py-2 text-center shadow-pop">
              <div className="text-[11px] font-semibold text-white/80">{t(locale, "scan_read")}</div>
              <div className="text-base font-bold tabular-nums" dir="ltr">{read}</div>
            </div>
          </div>
        ) : null}
        {failed ? (
          <div className="absolute inset-0 grid place-items-center p-6 text-center" data-testid="scan-failed">
            <div className="max-w-xs">
              <p className="text-sm leading-relaxed text-white/90">{message}</p>
              <button type="button" onClick={() => { setState("starting"); setRetry((n) => n + 1); }}
                      data-testid="scan-retry" className="btn-primary mt-3 h-11 px-4">{t(locale, "scan_retry")}</button>
            </div>
          </div>
        ) : null}
      </div>

      <p className="px-4 pt-3 text-center text-[12.5px] text-white/75">{t(locale, "scan_guide")}</p>

      <div className="flex items-center justify-between gap-2 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
        <button type="button" onClick={toggleTorch} disabled={!torch.available} data-testid="scan-torch"
                aria-pressed={torch.on} className={`scan-ctl ${torch.on ? "is-on" : ""}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6v4l-1 2v11a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V9L9 7z" /><path d="M12 9v2" /></svg>
          <span>{t(locale, "scan_torch")}</span>
        </button>
        <button type="button" onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))} data-testid="scan-switch"
                className="scan-ctl">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8a8 8 0 0 1 13-2M20 16a8 8 0 0 1-13 2" /><path d="M4 4v4h4M20 20v-4h-4" /></svg>
          <span>{t(locale, "scan_switch")}</span>
        </button>
        <button type="button" onClick={() => setContinuous((c) => !c)} data-testid="scan-continuous"
                aria-pressed={continuous} className={`scan-ctl ${continuous ? "is-on" : ""}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h11l-3-3M20 17H9l3 3" /></svg>
          <span>{t(locale, "scan_continuous")}</span>
        </button>
      </div>

      <button type="button" onClick={() => setManual((m) => !m)} data-testid="scan-manual-open"
              className="mx-4 mb-[max(14px,env(safe-area-inset-bottom))] h-11 rounded-xl bg-white/10 text-[13px] font-semibold text-white hover:bg-white/20">
        {t(locale, "scan_manual")}
      </button>

      {manual ? (
        <div className="absolute inset-x-0 bottom-0 z-10 rounded-t-3xl bg-surface p-4 text-ink shadow-pop" data-testid="scan-manual">
          <label className="label" htmlFor="scan-manual-input">{t(locale, "scan_manual_label")}</label>
          <div className="flex gap-2">
            <input id="scan-manual-input" className="input h-12 tabular-nums" dir="ltr" inputMode="numeric" autoFocus
                   value={manualValue} onChange={(e) => setManualValue(e.target.value)} data-testid="scan-manual-input" />
            <button type="button" className="btn-primary h-12 shrink-0 px-4" data-testid="scan-manual-send"
                    onClick={() => { const c = cleanScan(manualValue); if (usableScan(c)) { accept(c); setManual(false); setManualValue(""); } }}>
              {t(locale, "scan_manual_send")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
