"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/types";

type ProductDraft = {
  barcode: string;
  name_ar?: string;
  name_en?: string;
  generic_name?: string | null;
  manufacturer?: string | null;
  category?: string | null;
  unit?: string | null;
  product_type?: string;
  prescription_class?: string;
  regulatory_status?: string;
  active?: boolean;
};
type Props = {
  locale: Locale;
  onBarcode: (barcode: string) => void;
  onProduct: (product: ProductDraft) => void;
};
type DetectedCode = { rawValue: string; format?: string };
type Detector = { detect: (source: HTMLVideoElement) => Promise<DetectedCode[]> };
type BarcodeWindow = Window & { BarcodeDetector?: new (options?: { formats?: string[] }) => Detector };

function clean(value: string) { return value.replace(/[\s-]/g, "").trim(); }

export function BarcodeIntake({ locale, onBarcode, onProduct }: Props) {
  const ar = locale === "ar";
  const [value, setValue] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const [cameraSupported, setCameraSupported] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastLookup = useRef("");

  useEffect(() => {
    setCameraSupported(Boolean((window as BarcodeWindow).BarcodeDetector));
    return () => streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function lookup(raw: string) {
    const barcode = clean(raw);
    if (!barcode || barcode === lastLookup.current) return;
    lastLookup.current = barcode;
    setValue(barcode);
    onBarcode(barcode);
    setBusy(true);
    setStatus(ar ? "جارٍ البحث عن بيانات الصنف…" : "Looking up product details…");
    try {
      const response = await fetch(`/api/products/lookup?barcode=${encodeURIComponent(barcode)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "lookup_failed");
      if (data.found && data.product) {
        onProduct(data.product);
        setStatus(data.verified
          ? (ar ? "تم العثور على بيانات موثوقة." : "Verified product data found.")
          : (ar ? "تم العثور على سجل مرجعي؛ راجع البيانات قبل الحفظ والتفعيل." : "Reference record found. Review before saving or activation."));
      } else {
        setStatus(ar ? "لم يُعثر على الصنف في قاعدة البيانات المحلية. أكمل البيانات أو استورد ملف الموزع." : "No local match. Complete the details or import a distributor file.");
      }
    } catch {
      setStatus(ar ? "تعذر البحث الآن. يمكنك استكمال البيانات يدويًا." : "Lookup unavailable. You can complete the details manually.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!camera || !videoRef.current) return;
    let stopped = false;
    let timer = 0;
    const start = async () => {
      try {
        const DetectorCtor = (window as BarcodeWindow).BarcodeDetector;
        if (!DetectorCtor) throw new Error("barcode_detector_unavailable");
        const detector = new DetectorCtor({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code", "data_matrix"] });
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) { stream.getTracks().forEach((track) => track.stop()); return; }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        const scan = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes[0]?.rawValue;
            if (raw) {
              await lookup(raw);
              setCamera(false);
              return;
            }
          } catch { /* Continue scanning; transient frame errors are expected. */ }
          timer = window.setTimeout(scan, 220);
        };
        void scan();
      } catch {
        setStatus(ar ? "تعذر تشغيل الكاميرا. تحقق من الإذن أو استخدم قارئ USB/Bluetooth." : "Camera unavailable. Check permission or use a USB/Bluetooth scanner.");
        setCamera(false);
      }
    };
    void start();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [camera, ar]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      void lookup(value);
    }
  }

  return (
    <div className="sm:col-span-2 rounded-xl border p-3 space-y-2" style={{ borderColor: "var(--line)", background: "var(--surface)" }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="label">{ar ? "مسح الباركود والتعرّف التلقائي على الصنف" : "Scan barcode & identify product"}</label>
        <span className="text-[11px]" style={{ color: "var(--muted)" }}>{ar ? "كاميرا · USB · Bluetooth" : "Camera · USB · Bluetooth"}</span>
      </div>
      <div className="flex gap-2">
        <input ref={inputRef} className="input min-w-0 flex-1 font-mono" dir="ltr" inputMode="numeric"
          placeholder={ar ? "امسح الباركود هنا أو اكتبه" : "Scan or type barcode"}
          value={value} onChange={(event) => { setValue(event.target.value); lastLookup.current = ""; }}
          onKeyDown={handleKeyDown} onBlur={() => { if (value.trim()) void lookup(value); }} />
        <button type="button" className="btn-primary btn-sm" disabled={busy || !value.trim()} onClick={() => void lookup(value)}>
          {busy ? "…" : (ar ? "بحث" : "Lookup")}
        </button>
        <button type="button" className="btn-ghost btn-sm" disabled={!cameraSupported} onClick={() => setCamera((v) => !v)}>
          {camera ? (ar ? "إيقاف" : "Stop") : (ar ? "كاميرا" : "Camera")}
        </button>
      </div>
      {camera ? <video ref={videoRef} className="max-h-64 w-full rounded-xl bg-black object-contain" playsInline muted /> : null}
      {status ? <p className="text-xs leading-5" role="status" style={{ color: "var(--muted)" }}>{status}</p> : null}
      <p className="text-[11px] leading-5" style={{ color: "var(--muted)" }}>
        {ar ? "قارئ الباركود الخارجي يعمل كلوحة مفاتيح: اضغط داخل الخانة ثم امسح. يتم البحث تلقائيًا عند Enter أو عند مغادرة الخانة." : "External scanners work as a keyboard: focus this field and scan. Lookup runs on Enter or when leaving the field."}
      </p>
    </div>
  );
}
