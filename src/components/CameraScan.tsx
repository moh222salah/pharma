"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import { cleanScan, scanCheck, usableScan } from "@/lib/scan";

/* The capture sheet: the camera fills the screen, a wide window frames a 1D barcode, a cyan line
   travels inside it, and the controls a chemist needs sit at the bottom - torch, switch camera,
   close - with manual entry one tap away. A read never jumps silently: it buzzes, shows the code it
   read, then hands it to the caller. Continuous mode keeps the sheet open for the next item. */
type State = "starting" | "live" | "denied" | "nocamera" | "inuse" | "insecure" | "unsupported" | "error";

export function CameraScan({ locale, onClose, onCode, continuous: continuousDefault = false, startManual = false }: {
  locale: Locale; onClose: () => void; onCode: (code: string, source: "camera" | "manual") => void;
  continuous?: boolean; startManual?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const codeRef = useRef(onCode);
  codeRef.current = onCode;
  const [state, setState] = useState<State>("starting");
  const [torch, setTorch] = useState<{ on: boolean; available: boolean }>({ on: false, available: false });
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [read, setRead] = useState<string | null>(null);
  // A read that fails its check digit never leaves this sheet: the shop is told and the loop keeps going.
  const [bad, setBad] = useState<string | null>(null);
  const [continuous, setContinuous] = useState(continuousDefault);
  const [retry, setRetry] = useState(0);
  const [manual, setManual] = useState(startManual);
  // A phone with one camera and no torch should not be shown two dead buttons.
  const [cameras, setCameras] = useState(1);
  const [manualValue, setManualValue] = useState("");
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const readTimer = useRef<number | undefined>(undefined);

  const accept = useCallback((raw: unknown) => {
    const code = cleanScan(raw);
    if (!usableScan(code)) return;
    if (scanCheck(code) === "suspect") {
      if (lastRef.current.code !== code) {
        lastRef.current = { code, at: Date.now() };
        try { navigator.vibrate?.([18, 60, 18]); } catch { /* no motor, no error */ }
        setBad(code);
        window.clearTimeout(readTimer.current);
        readTimer.current = window.setTimeout(() => setBad(null), 2600);
      }
      return;
    }
    const now = Date.now();
    if (lastRef.current.code === code && now - lastRef.current.at < 1800) return;
    lastRef.current = { code, at: now };
    try { navigator.vibrate?.(35); } catch { /* a device without a motor is not an error */ }
    setRead(code);
    window.clearTimeout(readTimer.current);
    if (continuous) {
      readTimer.current = window.setTimeout(() => setRead(null), 900);
      codeRef.current(code, "camera");
    } else {
      readTimer.current = window.setTimeout(() => { codeRef.current(code, "camera"); onClose(); }, 620);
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
          video: { facingMode: { ideal: facing }, width: { ideal: 3840 }, height: { ideal: 2160 }, focusMode: "continuous" } as MediaTrackConstraints, audio: false,
        });
        if (cancelled) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0] as MediaStreamTrack & { getCapabilities?: () => any; applyConstraints?: (c: any) => Promise<void> };
        const caps = (track?.getCapabilities?.() ?? {}) as {
          torch?: boolean; width?: { max?: number }; height?: { max?: number };
          focusMode?: string[]; zoom?: { min?: number; max?: number; step?: number };
        };
        setTorch({ on: false, available: Boolean(caps.torch) });
        // The highest resolution this camera will give us, focused continuously: a 1D bar on a
        // pack held at arm's length needs the sensor's own pixels, not a 720p preview. Whatever
        // the device refuses is simply not applied - the stream we already have keeps working.
        try {
          const advanced: Record<string, unknown>[] = [];
          const wide = caps.width?.max, tall = caps.height?.max;
          const constraints: Record<string, unknown> = {};
          if (wide && tall) { constraints.width = { ideal: wide }; constraints.height = { ideal: tall }; }
          if (caps.focusMode?.includes("continuous")) advanced.push({ focusMode: "continuous" });
          if (caps.zoom?.min != null) advanced.push({ zoom: caps.zoom.min });
          if (advanced.length) constraints.advanced = advanced;
          if (Object.keys(constraints).length) await track.applyConstraints(constraints as MediaTrackConstraints);
        } catch { /* a camera that will not renegotiate is still a working camera */ }
        const video = videoRef.current;
        if (video) { video.srcObject = stream; await video.play().catch(() => {}); }
        setState("live");
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          setCameras(Math.max(1, devices.filter((d) => d.kind === "videoinput").length));
        } catch { /* a browser that will not list devices still has one */ }

        // One loop, and the frame the decoder sees is a crop of the window at the camera's own
        // resolution - not a downscaled copy of the whole picture. A phone that hands us 1920 wide
        // gives the bars roughly a thousand pixels across, which is what a 1D bar needs.
        const zxlib: any = await import("@zxing/library");
        const hints = new Map();
        hints.set(zxlib.DecodeHintType.POSSIBLE_FORMATS, [
          zxlib.BarcodeFormat.EAN_13, zxlib.BarcodeFormat.EAN_8, zxlib.BarcodeFormat.UPC_A,
          zxlib.BarcodeFormat.UPC_E, zxlib.BarcodeFormat.ITF, zxlib.BarcodeFormat.CODE_128,
          zxlib.BarcodeFormat.CODE_39, zxlib.BarcodeFormat.CODABAR,
        ]);
        hints.set(zxlib.DecodeHintType.TRY_HARDER, true);
        hints.set(zxlib.DecodeHintType.ALSO_INVERTED, true);
        const reader = new zxlib.BrowserMultiFormatReader(hints);
        // Where the browser has its own detector, let it look at the same crop: on Android it reads
        // a 1D bar from a moving hand better than any wasm decoder does.
        const native = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
        let detector: any = null;
        if (native) {
          try {
            const formats: string[] = (await native.getSupportedFormats?.()) ?? [];
            const wanted = ["ean_13", "ean_8", "upc_a", "upc_e", "itf", "code_128", "code_39"].filter((f) => formats.includes(f));
            detector = new native(wanted.length ? { formats: wanted } : undefined);
          } catch { detector = null; }
        }
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        let stopFlag = false;
        let raf = 0;
        let lastTry = 0;
        const tick = () => {
          if (stopFlag || cancelled) return;
          raf = requestAnimationFrame(tick);
          const v = videoRef.current;
          const now = performance.now();
          if (!v || !ctx || v.readyState < 2 || now - lastTry < 90) return;
          lastTry = now;
          // the window is the middle band of the preview; decode that, and the whole frame as a fallback
          const vw = v.videoWidth || 0, vh = v.videoHeight || 0;
          if (!vw || !vh) return;
          const boxes = [
            { x: vw * 0.05, y: vh * 0.34, w: vw * 0.9, h: vh * 0.32 },
            { x: 0, y: 0, w: vw, h: vh },
          ];
          for (const b of boxes) {
            const scale = Math.min(1, 1920 / b.w);
            canvas.width = Math.max(1, Math.round(b.w * scale));
            canvas.height = Math.max(1, Math.round(b.h * scale));
            ctx.drawImage(v, b.x, b.y, b.w, b.h, 0, 0, canvas.width, canvas.height);
            if (detector) {
              detector.detect(canvas).then((found: any[]) => {
                const value = found?.[0]?.rawValue;
                if (value) accept(value);
              }).catch(() => { /* a frame the browser will not read is not an error */ });
            }
            try {
              const result = reader.decodeFromCanvas(canvas);
              const text = result?.getText?.();
              if (text) { accept(text); return; }
            } catch { /* NotFoundException on most frames is the normal case */ }
          }
        };
        raf = requestAnimationFrame(tick);
        stop = () => { stopFlag = true; cancelAnimationFrame(raf); };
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
        {bad ? (
          <div className="absolute inset-x-0 bottom-4 flex justify-center px-6" data-testid="scan-bad">
            <p className="rounded-full bg-[#2a1030]/95 px-4 py-2 text-center text-[13px] font-semibold text-white">
              {locale === "ar"
                ? `القراءة غير مكتملة — \u2066${bad}\u2067. امسح العلبة مرة أخرى.`
                : `Incomplete read — ${bad}. Scan the pack again.`}
            </p>
          </div>
        ) : null}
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

      <div className="flex items-center justify-center gap-3 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
        {torch.available ? (
        <button type="button" onClick={toggleTorch} data-testid="scan-torch"
                aria-pressed={torch.on} className={`scan-ctl ${torch.on ? "is-on" : ""}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6v4l-1 2v11a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V9L9 7z" /><path d="M12 9v2" /></svg>
          <span>{t(locale, "scan_torch")}</span>
        </button>
        ) : null}
        {cameras > 1 ? (
        <button type="button" onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))} data-testid="scan-switch"
                className="scan-ctl">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8a8 8 0 0 1 13-2M20 16a8 8 0 0 1-13 2" /><path d="M4 4v4h4M20 20v-4h-4" /></svg>
          <span>{t(locale, "scan_switch")}</span>
        </button>
        ) : null}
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
                    onClick={() => {
                      const c = cleanScan(manualValue);
                      if (!usableScan(c)) return;
                      try { navigator.vibrate?.(35); } catch { /* no motor */ }
                      setManual(false); setManualValue("");
                      codeRef.current(c, "manual"); onClose();
                    }}>
              {t(locale, "scan_manual_send")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
