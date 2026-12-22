"use client";

import { useEffect, useState } from "react";

/** Light, dark, or follow the device. The choice is remembered on this device. */
export function ThemeToggle({ labels }: { labels: { light: string; dark: string } }) {
  const [mode, setMode] = useState<"light" | "dark">("light");

  useEffect(() => {
    const saved = localStorage.getItem("pharma-theme");
    const system = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    const next = (saved as "light" | "dark") || system;
    setMode(next);
    document.documentElement.dataset.theme = next;
  }, []);

  function flip() {
    const next = mode === "dark" ? "light" : "dark";
    setMode(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("pharma-theme", next);
  }

  return (
    <button onClick={flip} className="btn-ghost btn-sm min-w-11" aria-label={mode === "dark" ? labels.light : labels.dark}
            data-testid="theme-toggle" title={mode === "dark" ? labels.light : labels.dark}>
      {mode === "dark" ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
      )}
    </button>
  );
}
