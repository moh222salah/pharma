"use client";

import { useEffect, useState } from "react";

type Toast = { id: number; text: string; tone: "ok" | "warn" | "bad" };

/** Anything can raise a toast with window.dispatchEvent(new CustomEvent("pharma:toast", { detail })). */
export function ToastHost() {
  const [items, setItems] = useState<Toast[]>([]);

  useEffect(() => {
    function onToast(e: Event) {
      const detail = (e as CustomEvent).detail as { text: string; tone?: Toast["tone"] };
      if (!detail?.text) return;
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev.slice(-2), { id, text: detail.text, tone: detail.tone ?? "ok" }]);
      setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 4200);
    }
    window.addEventListener("pharma:toast", onToast);
    return () => window.removeEventListener("pharma:toast", onToast);
  }, []);

  if (!items.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 lg:bottom-4 z-[60] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id}
             className={`pointer-events-auto animate-pop-in rounded-xl px-4 py-2.5 text-sm shadow-pop ${
               t.tone === "bad" ? "bg-danger text-accent-ink" : t.tone === "warn" ? "bg-warn text-accent-ink" : "bg-ink text-bg"
             }`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
