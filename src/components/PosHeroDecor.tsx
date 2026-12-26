"use client";

import { useEffect, useState, type CSSProperties, type RefObject } from "react";
import type { Locale } from "@/lib/i18n";

// What the search box types by itself while it is empty, one language after the other.
const WORDS = [
  "ابحث باسم الدواء...", "Search by name...", "باراسيتامول 500 مجم", "Augmentin 1g", "امسح الباركود",
  "Scan barcode", "فيتامين سي فوّار", "Omega 3 Capsules", "شراب للكحة", "Vitamin D3 Drops",
];
// On a phone the field is half a hero wide, and a long phrase was caught mid-word there. The
// animation is the effect he wants; the phrase is what has to fit. Same typing, shorter lines.
const WORDS_SHORT = [
  "ابحث بالاسم", "Search...", "باراسيتامول", "Augmentin", "امسح الباركود", "Scan barcode",
];

/** Types into the input's placeholder directly, so the till never re-renders for it. */
export function TypingPlaceholder({ target, locale, short = false }: {
  target: RefObject<HTMLInputElement | null>; locale: Locale; short?: boolean;
}) {
  const words = short ? WORDS_SHORT : WORDS;
  useEffect(() => {
    // On a narrow field the animation is what read as a truncated word: any phrase caught
    // mid-word looks cut off, however short the phrase is. There the field keeps one complete
    // short placeholder and no typing; the full wording returns where there is room for it.
    if (short) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = locale === "ar" ? 0 : 1, n = 0, step = 1;
    let timer: ReturnType<typeof setTimeout>;
    const type = () => {
      const word = words[i];
      let wait = 70;
      n += step;
      if (step < 0) wait = 26;
      if (n >= word.length) { step = -1; wait = 1400; }
      else if (n <= 0) { step = 1; i = (i + 1) % words.length; wait = 220; }
      const el = target.current;
      if (el) {
        // Isolated, so an English line keeps its dots at its own end on an Arabic page.
        el.placeholder = `\u2068${word.slice(0, Math.max(0, n))}\u2069`;
        el.dataset.lang = /^[A-Za-z]/.test(word) ? "en" : "ar";
      }
      timer = setTimeout(type, wait);
    };
    timer = setTimeout(type, 900);
    return () => clearTimeout(timer);
  }, [target, locale, short]);
  return null;
}

/** Today's date and a ticking clock, kept in their own component so only they redraw. */
export function HeroClock({ locale }: { locale: Locale }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!now) return null;
  return (
    <span className="phx-clock">
      <small>{now.toLocaleDateString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long" })}</small>
      <b dir="ltr">{now.toLocaleTimeString("en-GB")}</b>
    </span>
  );
}

const float = (d: number, t: string) => ({ "--d": d, "--t": t }) as CSSProperties;

/** The ring, the pointer light, the light sweep and the floating medical line art. */
export function HeroDecor() {
  return (
    <>
      <span aria-hidden className="phx-ring" />
      <span aria-hidden className="phx-field" />
      <span aria-hidden className="phx-fx">
        <b className="phx-m phx-m0" style={float(2.4, "6s")}><svg viewBox="0 0 48 48"><g transform="rotate(45 24 24)"><rect x="16" y="4" width="16" height="40" rx="8" fill="#ffffffe6" /><path d="M16 24h16v12a8 8 0 01-16 0z" fill="#2dd4bf" /></g></svg></b>
        <b className="phx-m phx-m1" style={float(-1.8, "7s")}><svg viewBox="0 0 48 48"><rect x="16" y="4" width="16" height="7" rx="2" fill="#7dd3fc" /><path d="M14 11h20l3 6v24a3 3 0 01-3 3H14a3 3 0 01-3-3V17z" fill="#ffffff26" stroke="#e0f2fe" strokeWidth="2" /><rect x="11" y="23" width="26" height="14" fill="#fff" /><path d="M17 28h14M17 33h9" stroke="#0d9488" strokeWidth="3" strokeLinecap="round" /></svg></b>
        <b className="phx-m phx-m2" style={float(-2.6, "8s")}><svg viewBox="0 0 48 48"><g fill="none" stroke="#a5f3fc" strokeWidth="2.6" strokeLinecap="round"><path d="M12 6v12a10 10 0 0020 0V6M22 28v5a9 9 0 0018 0v-4" /><circle cx="40" cy="24" r="5" fill="#2dd4bf" /><path d="M9 6h6M29 6h6" /></g></svg></b>
        <b className="phx-m phx-m3" style={float(-1.4, "9s")}><svg viewBox="0 0 48 48"><g fill="none" strokeLinecap="round" strokeWidth="2.4"><path d="M14 3c0 12 20 12 20 22S14 33 14 45" stroke="#5eead4" /><path d="M34 3c0 12-20 12-20 22s20 8 20 20" stroke="#93c5fd" /><path d="M18 10h12M19 19h10M19 31h10M18 39h12" stroke="#ffffffaa" /></g></svg></b>
        <b className="phx-m phx-m4" style={float(2.8, "8.5s")}><svg viewBox="0 0 48 48"><g fill="none" stroke="#e0f2fe" strokeWidth="2.4" strokeLinejoin="round"><path d="M8 22h32c0 11-7 18-16 18S8 33 8 22z" fill="#38bdf855" /><path d="M18 44h12M28 20L40 6" strokeLinecap="round" strokeWidth="4" /></g></svg></b>
        <i className="phx-beam" />
        <i className="phx-spot" />
      </span>
    </>
  );
}
