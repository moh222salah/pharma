"use client";

import { useRef, useState } from "react";
import { parsePack, type OcrLine, type PackRead } from "@/lib/pack-parse";

/**
 * Reading the carton.
 *
 * A pack's barcode is often unknown to every database, but the carton itself is printed with the
 * name, the company, the strength and the registration number. The photo is read here, in the
 * browser, with Arabic and English text recognition running from the app's own files: the picture
 * never leaves the device, and what comes back is text the shop can see before it is used.
 */
export function PackReader({
  locale,
  onRead,
  compact,
}: {
  locale: "ar" | "en";
  onRead: (read: PackRead) => void;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "working" | "done" | "failed">("idle");
  const [progress, setProgress] = useState(0);

  async function read(file: File) {
    setState("working");
    setProgress(5);
    try {
      const bitmap = await createImageBitmap(file);
      const long = Math.max(bitmap.width, bitmap.height);
      const scale = Math.min(2, Math.max(1, 1800 / long));
      const w = Math.round(bitmap.width * scale);
      const h = Math.round(bitmap.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.drawImage(bitmap, 0, 0, w, h);
      // Print on a curved carton is low contrast; stretching the greys is what makes the letters
      // separable, and it costs nothing on a photo that is already clean.
      const img = ctx.getImageData(0, 0, w, h);
      const data = img.data;
      const hist = new Array(256).fill(0);
      for (let i = 0; i < data.length; i += 4) {
        const g = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
        data[i] = data[i + 1] = data[i + 2] = g;
        hist[g] += 1;
      }
      const total = w * h;
      let lo = 0;
      let hi = 255;
      let acc = 0;
      for (let i = 0; i < 256; i += 1) {
        acc += hist[i];
        if (acc > total * 0.02) { lo = i; break; }
      }
      acc = 0;
      for (let i = 255; i >= 0; i -= 1) {
        acc += hist[i];
        if (acc > total * 0.02) { hi = i; break; }
      }
      const span = Math.max(1, hi - lo);
      for (let i = 0; i < data.length; i += 4) {
        const v = Math.max(0, Math.min(255, ((data[i] - lo) * 255) / span));
        data[i] = data[i + 1] = data[i + 2] = v;
      }
      ctx.putImageData(img, 0, 0);

      setProgress(20);
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker(["ara", "eng"], 1, {
        langPath: "/tess",
        workerPath: "/tess/worker.min.js",
        corePath: "/tess",
        gzip: false,
        workerBlobURL: false,
        logger: (m: { status?: string; progress?: number }) => {
          if (m.status === "recognizing text") setProgress(30 + Math.round((m.progress ?? 0) * 65));
        },
      });
      const { data: out } = await worker.recognize(canvas.toDataURL("image/jpeg", 0.92), {}, { blocks: true, text: true });
      await worker.terminate();
      // The line boxes carry how tall each line's letters were, which is what tells the trade name
      // apart from the small print around it.
      const ocrLines: OcrLine[] = [];
      for (const block of (out as unknown as { blocks?: { paragraphs?: { lines?: { text?: string; bbox?: { y0?: number; y1?: number } }[] }[] }[] }).blocks ?? []) {
        for (const para of block.paragraphs ?? []) {
          for (const line of para.lines ?? []) {
            const t = (line.text ?? "").trim();
            if (t) ocrLines.push({ text: t, height: (line.bbox?.y1 ?? 0) - (line.bbox?.y0 ?? 0) });
          }
        }
      }
      const parsed = parsePack(out.text ?? "", ocrLines);
      setProgress(100);
      setState(Object.keys(parsed.fields).length ? "done" : "failed");
      onRead(parsed);
    } catch {
      setState("failed");
    }
  }

  return (
    <div className={compact ? "" : "mt-2"}>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        data-testid="pack-photo-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void read(file);
        }}
      />
      <button
        type="button"
        className="btn btn-ghost min-h-11 px-3 text-[12px]"
        data-testid="pack-photo"
        disabled={state === "working"}
        onClick={() => input.current?.click()}
      >
        <span aria-hidden="true">◎</span>
        <span>
          {state === "working"
            ? locale === "ar" ? `بقرا العلبة… ${progress}%` : `Reading the pack… ${progress}%`
            : locale === "ar" ? "صوّر العلبة واقرا بياناتها" : "Photograph the pack and read it"}
        </span>
      </button>
      {state === "working" ? (
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {state === "failed" ? (
        <p className="mt-1 text-[11px] text-muted" data-testid="pack-photo-failed">
          {locale === "ar"
            ? "الصورة مش واضحة كفاية — قرّب الكاميرا من الكتابة وخد صورة تانية في نور."
            : "The photo is not clear enough - move closer to the print and take another in good light."}
        </p>
      ) : null}
    </div>
  );
}
