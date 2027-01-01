"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { Locale } from "@/lib/i18n";

/* His order of 20:35: four phrases, in this order, one after the other. Each types in from its own
   edge and comes to rest on the middle of the field, holds two seconds, fades, and the next one
   follows. No other wording: these are the four he asked for. */
/* His order of 21:00, in this order: each phrase in its own language, Arabic from the right edge
   and English from the left, one after the other, never two of a kind together. */
const CYCLE = [
  { lang: "ar", text: "ابحث بالاسم" },
  { lang: "en", text: "Search by name" },
  { lang: "ar", text: "ابحث بالباركود" },
  { lang: "en", text: "Search by barcode" },
] as const;
const STILL = { ar: "ابحث بالاسم", en: "Search by name" } as const;


/** The typewriter placeholder. It sits over the empty field, anchored to that language's reading
    edge, and stops the moment its caret reaches the middle of the box. It is absolutely placed and
    driven by its own timers, so the field never reflows and the till never re-renders for it. */
export function TypingPlaceholder({ target, locale }: {
  target: RefObject<HTMLInputElement | null>; locale: Locale;
}) {
  const host = useRef<HTMLSpanElement | null>(null);
  const run = useRef<HTMLSpanElement | null>(null);
  const bar = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const field = target.current, box = host.current, text = run.current, caret = bar.current;
    if (!field || !box || !text || !caret) return;

    // The typed line has to be the field's own face: same family, same size, same tracking, at
    // every breakpoint. It is measured with a hidden copy of the same styles.
    const meas = document.createElement("span");
    meas.className = "phx-ph-meas";
    box.appendChild(meas);
    const dress = () => {
      const cs = getComputedStyle(field);
      const face = `font-family:${cs.fontFamily};font-size:${cs.fontSize};font-weight:${cs.fontWeight};` +
        `font-style:${cs.fontStyle};letter-spacing:${cs.letterSpacing};`;
      meas.style.cssText = face;
      text.style.cssText = face;
      box.style.fontSize = cs.fontSize;
    };
    dress();

    let token = 0;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const rest = (ms: number) => new Promise<void>((done) => { timer = setTimeout(done, ms); });
    const widthOf = (s: string) => { meas.textContent = s; return meas.getBoundingClientRect().width; };

    /* The index the line stops at: the first character that carries it to the middle of the field.
       When a whole word ends within four characters of that point the stop moves to it, because a
       word cut in half reads as a bug while a caret a few characters off still reads as the middle.
       Both phrases are built from short words for that reason: wherever the middle falls, a word
       end is never far from it. */
    const stopAt = (phrase: string, half: number) => {
      let at = phrase.length;
      for (let i = 1; i <= phrase.length; i++) {
        if (widthOf(phrase.slice(0, i)) >= half) { at = i; break; }
      }
      let best = at, nearest = 5;
      for (let i = 1; i <= phrase.length; i++) {
        if (i !== phrase.length && phrase[i] !== " ") continue;
        const d = Math.abs(i - at);
        if (d < nearest) { nearest = d; best = i; }
      }
      return best;
    };

    /* The reveal, his way (21:00): the whole phrase is set at once, exactly centred in the field,
       and it is uncovered from its own edge with a clip, so the letters arrive one by one from the
       right for Arabic and from the left for English without ever being re-laid out. Nothing is
       rebuilt per character, which is what breaks the joining in Arabic: the text is whole the
       whole time and only the window over it moves. The caret rides the edge of that window. */
    const cycle = async (step: number, mine: number) => {
      const live = () => !cancelled && mine === token;
      const { lang, text: phrase } = CYCLE[step % CYCLE.length];
      dress();
      box.dataset.phLang = lang;
      box.dataset.phPhase = "typing";
      box.style.opacity = "1";
      caret.style.visibility = "hidden";
      // The line is centred in the box by the box itself, then measured where it actually landed.
      // Physical left, not inline-start: under RTL the inline form anchors the line's right edge to
      // the middle, which parked every Arabic phrase half its own width off centre.
      run.current!.style.position = "absolute";
      run.current!.style.left = "50%";
      run.current!.style.right = "auto";
      run.current!.style.transform = "translateX(-50%)";
      run.current!.style.whiteSpace = "nowrap";
      text.textContent = phrase;
      await rest(40);
      if (!live()) return;
      const total = text.getBoundingClientRect().width || widthOf(phrase);
      const boxW = box.clientWidth || field.clientWidth;
      const left = Math.max(0, (boxW - total) / 2);          // where the line starts, from the left
      const right = left + total;
      const rtl = lang === "ar";
      const at = (w: number) => {                             // caret x inside the box, from the left
        return rtl ? right - w : left + w;
      };
      const clip = (w: number) => {
        const keep = Math.max(0, Math.min(total, w));
        text.style.clipPath = rtl
          ? `inset(0 0 0 ${(total - keep).toFixed(2)}px)`
          : `inset(0 ${(total - keep).toFixed(2)}px 0 0)`;
      };
      // One step per character, each at the width that character really takes in this face.
      const stops: number[] = [];
      for (let i = 1; i <= phrase.length; i++) stops.push(widthOf(phrase.slice(0, i)));
      stops[stops.length - 1] = total;
      clip(0);
      caret.style.visibility = "visible";
      caret.style.position = "absolute";
      caret.style.insetInlineStart = "auto";
      caret.style.transform = "none";
      caret.style.left = `${at(0).toFixed(2)}px`;
      await rest(70);
      for (const w of stops) {
        if (!live()) return;
        clip(w);
        caret.style.left = `${at(w).toFixed(2)}px`;
        box.dataset.phChars = String(stops.indexOf(w) + 1);
        await rest(58);
      }
      if (!live()) return;
      // Whole, centred, caret resting at the end of the line for two seconds.
      box.dataset.phPhase = "hold";
      caret.classList.add("is-hold");
      await rest(2000);
      caret.classList.remove("is-hold");
      if (!live()) return;
      box.dataset.phPhase = "leaving";
      box.style.opacity = "0";
      await rest(280);
      if (!live()) return;
      text.textContent = "";
      text.style.clipPath = "none";
      box.dataset.phChars = "0";
      await rest(170);
      if (!live()) return;
      void cycle(step + 1, mine);
    };

    const start = () => {
      token += 1;
      box.style.opacity = "0";
      box.dataset.phPhase = "idle";
      void cycle(locale === "ar" ? 0 : 2, token);
    };

    const still = () => {
      token += 1;
      box.dataset.phLang = locale === "ar" ? "ar" : "en";
      box.dataset.phPhase = "still";
      text.textContent = STILL[locale === "ar" ? "ar" : "en"];
      text.style.position = "absolute";
      text.style.left = "50%";
      text.style.right = "auto";
      text.style.transform = "translateX(-50%)";
      text.style.whiteSpace = "nowrap";
      text.style.clipPath = "none";
      caret.style.visibility = "hidden";
      box.style.opacity = "1";
    };

    const hide = () => { token += 1; box.dataset.phPhase = "hidden"; box.style.opacity = "0"; };
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const onInput = () => { if (field.value) hide(); else if (document.activeElement !== field) start(); };
    const onFocus = () => hide();
    const onBlur = () => { if (!field.value) start(); };
    const onResize = () => { if (!field.value && document.activeElement !== field) start(); };

    field.addEventListener("input", onInput);
    field.addEventListener("focus", onFocus);
    field.addEventListener("blur", onBlur);
    window.addEventListener("resize", onResize);

    if (quiet) still();
    else if (!field.value && document.activeElement !== field) start();
    else hide();

    return () => {
      cancelled = true;
      token += 1;
      if (timer) clearTimeout(timer);
      meas.remove();
      field.removeEventListener("input", onInput);
      field.removeEventListener("focus", onFocus);
      field.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onResize);
    };
  }, [target, locale]);

  return (
    <span ref={host} aria-hidden className="phx-ph" data-ph-lang={locale} data-ph-phase="idle">
      <span ref={run} className="phx-ph-run" />
      <i ref={bar} className="phx-ph-caret" />
    </span>
  );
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
        {/* One family of medical line art in the band, all of it in currentColor so the theme
            decides the ink and every shape carries the same weight: on the page background they are
            deep navy, at night they lift to the same light blue as the rest of the hero. */}
        <b className="phx-m phx-m1" style={float(-1.8, "7s")}><svg viewBox="0 0 48 48"><g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="17" y="5" width="14" height="6" rx="2" fill="currentColor" stroke="none" /><path d="M14 11h20l3 6v24a3 3 0 01-3 3H14a3 3 0 01-3-3V17z" /><path d="M12 23h24" /><path d="M17 29h14M17 34h9" strokeWidth="2" /></g></svg></b>
        <b className="phx-m phx-m2" style={float(-2.6, "8s")}><svg viewBox="0 0 48 48"><g fill="none" stroke="currentColor" strokeWidth="2.2" vectorEffect="non-scaling-stroke" strokeLinecap="round"><path d="M12 6v12a10 10 0 0020 0V6M22 28v5a9 9 0 0018 0v-4" /><circle cx="40" cy="24" r="5" /><path d="M9 6h6M29 6h6" /></g></svg></b>
        <b className="phx-m phx-m3" style={float(-1.4, "9s")}><svg viewBox="0 0 48 48"><g fill="none" strokeLinecap="round" strokeWidth="2.4"><path d="M14 3c0 12 20 12 20 22S14 33 14 45" stroke="currentColor" /><path d="M34 3c0 12-20 12-20 22s20 8 20 20" stroke="currentColor" strokeOpacity=".6" /><path d="M18 10h12M19 19h10M19 31h10M18 39h12" stroke="currentColor" strokeOpacity=".55" /></g></svg></b>
        <b className="phx-m phx-m4" style={float(2.8, "8.5s")}><svg viewBox="0 0 48 48"><g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"><path d="M8 22h32c0 11-7 18-16 18S8 33 8 22z" fill="currentColor" fillOpacity=".12" /><path d="M18 44h12M28 20L40 6" strokeLinecap="round" strokeWidth="3.4" /></g></svg></b>
        {/* A pulse trace along the band's foot: a still rule plus one bright dash travelling it, so
            the trace is there to see at 1x on a phone and still moves. */}
        {/* A medical cross, not another helix: the marks already carry a DNA glyph, so a second
            one read as a repeat. It sits in the empty run beside the title where a desk has room. */}
        {/* Dark medical line work in the empty run beside the title: a flask and a cross, deep navy
            at a low opacity, a desk only. At phone widths the band has no empty run, so the pulse
            trace along the foot is the whole layer there. */}
        <i className="phx-med2" aria-hidden>
          <svg viewBox="0 0 32 32"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d="M12 4h8M13 4v8l-5 9a3 3 0 002.6 4.5h10.8A3 3 0 0024 21l-5-9V4" /><path d="M10.5 19h11" /></g></svg>
        </i>
        <i className="phx-aur phx-aur1" />
        <i className="phx-aur phx-aur2" />
        <i className="phx-beam" />
        <i className="phx-spot" />
        {/* The colour marks of the navy hero. A desk only: globals.css hides them below 1024px. */}
        {/* His order of 17:02: the marks are a rail in the hero's own row, between the shift chip
            and the title, filling whatever free run the band has at that width - evenly spread, small,
            never clustered beside the title and never touching it. */}
      </span>
    </>
  );
}

/** The hero's mark rail: one horizontal row that fills the free run between the shift chip and
    the title, so the marks are spread across the band instead of bunched beside the word. */
export function HeroRail() {
  return (
    <span aria-hidden className="phx-rail">
        <b className="phx-k phx-k0" style={float(2.4, "6s")}><svg viewBox="0 0 48 48"><g transform="rotate(45 24 24)"><rect x="16" y="4" width="16" height="40" rx="8" fill="#ffffffe6" /><path d="M16 24h16v12a8 8 0 01-16 0z" fill="#2dd4bf" /></g></svg></b>
        <b className="phx-k phx-k1" style={float(-1.8, "7s")}><svg viewBox="0 0 48 48"><rect x="16" y="4" width="16" height="7" rx="2" fill="#7dd3fc" /><path d="M14 11h20l3 6v24a3 3 0 01-3 3H14a3 3 0 01-3-3V17z" fill="#ffffff26" stroke="#e0f2fe" strokeWidth="2" /><rect x="11" y="23" width="26" height="14" fill="#fff" /><path d="M17 28h14M17 33h9" stroke="#0d9488" strokeWidth="3" strokeLinecap="round" /></svg></b>
        <b className="phx-k phx-k2" style={float(-2.6, "8s")}><svg viewBox="0 0 48 48"><g fill="none" stroke="#a5f3fc" strokeWidth="2.6" strokeLinecap="round"><path d="M12 6v12a10 10 0 0020 0V6M22 28v5a9 9 0 0018 0v-4" /><circle cx="40" cy="24" r="5" fill="#2dd4bf" /><path d="M9 6h6M29 6h6" /></g></svg></b>
        <b className="phx-k phx-k3" style={float(-1.4, "9s")}><svg viewBox="0 0 48 48"><g fill="none" strokeLinecap="round" strokeWidth="2.4"><path d="M14 3c0 12 20 12 20 22S14 33 14 45" stroke="#5eead4" /><path d="M34 3c0 12-20 12-20 22s20 8 20 20" stroke="#93c5fd" /><path d="M18 10h12M19 19h10M19 31h10M18 39h12" stroke="#ffffffaa" /></g></svg></b>
        <b className="phx-k phx-k4" style={float(2.8, "8.5s")}><svg viewBox="0 0 48 48"><g fill="none" stroke="#e0f2fe" strokeWidth="2.4" strokeLinejoin="round"><path d="M8 22h32c0 11-7 18-16 18S8 33 8 22z" fill="#38bdf855" /><path d="M18 44h12M28 20L40 6" strokeLinecap="round" strokeWidth="4" /></g></svg></b>
    </span>
  );
}
