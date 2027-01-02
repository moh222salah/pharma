"use client";

import { useEffect, useRef, useState } from "react";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type State = "checking" | "available" | "instructions" | "installing" | "installed" | "dismissed" | "unsupported";

const DISMISSED = "pharma-install-dismissed";

const TEXT = {
  ar: {
    title: "ثبّت تطبيق PHARMA على جهازك", short: "ثبّت التطبيق", body: "يفتح من أيقونة مستقلة، بنفس الشاشات والبيانات.",
    install: "تثبيت التطبيق", installing: "جارٍ التثبيت", installed: "تم التثبيت", later: "لاحقًا",
    ios: "في Safari اضغط زر المشاركة ثم اختر «إضافة إلى الشاشة الرئيسية».",
    other: "افتح قائمة المتصفح ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».",
    update: "تحديث جديد جاهز", reload: "حدّث الآن",
  },
  en: {
    title: "Install PHARMA on your device", short: "Install app", body: "Opens from its own icon, with the same screens and data.",
    install: "Install App", installing: "Installing", installed: "Installed", later: "Later",
    ios: "In Safari tap the Share button, then choose Add to Home Screen.",
    other: "Open the browser menu, then choose Install app or Add to Home screen.",
    update: "An update is ready", reload: "Reload",
  },
};

const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const dismissed = () => { try { return localStorage.getItem(DISMISSED) === "1"; } catch { return false; } };

/** Registers the service worker, offers installation, and announces a waiting update. It sits in
    the page flow above the shell, so it never covers a control. */
/** The moment this tab last took an update, so the same one is never announced twice. */
const APPLIED = "pharma-update-applied";

export function PwaShell({ locale }: { locale: "ar" | "en" }) {
  const text = TEXT[locale];
  const prompt = useRef<PromptEvent | null>(null);
  const [state, setState] = useState<State>("checking");
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      prompt.current = e as PromptEvent;
      setState(dismissed() ? "dismissed" : "available");
    };
    const onInstalled = () => setState("installed");
    // The "install the app" row in the menu reopens a banner that was put away.
    const onAsk = () => {
      try { localStorage.removeItem(DISMISSED); } catch {}
      setState(prompt.current ? "available" : "instructions");
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("pharma:install", onAsk);
    if (!standalone() && isIos()) setState(dismissed() ? "dismissed" : "instructions");
    else if (!("serviceWorker" in navigator)) setState("unsupported");
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("pharma:install", onAsk);
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let reg: ServiceWorkerRegistration | null = null;
    let asked = false;
    const look = () => { if (document.visibilityState === "visible") reg?.update().catch(() => {}); };
    // A worker that has taken over leaves nothing to announce: the line goes before the reload,
    // so a page that is already the new build never shows an update it no longer has.
    const onTaken = () => {
      setWaiting(null);
      try { sessionStorage.setItem(APPLIED, String(Date.now())); } catch {}
      if (asked) window.location.reload();
    };
    // A screen where a sale or a shift is open keeps the update until the person taps it: nothing
    // may reload under a cashier mid-transaction. Everywhere else the new build takes over by
    // itself after a beat, so a finished build can never look like nothing shipped.
    const busyScreen = () => /\/(pos|shifts)(\/|$)/.test(window.location.pathname);
    const offer = (worker: ServiceWorker) => {
      // The page that just took an update must not be told again about the same one.
      try {
        const at = Number(sessionStorage.getItem(APPLIED) ?? 0);
        if (at && Date.now() - at < 60_000) return;
      } catch {}
      setWaiting(worker);
      if (!busyScreen()) {
        window.setTimeout(() => {
          asked = true;
          worker.postMessage({ type: "SKIP_WAITING" });
        }, 2200);
      }
    };
    navigator.serviceWorker.addEventListener("controllerchange", onTaken);
    document.addEventListener("visibilitychange", look);
    const onApply = () => { asked = true; };
    window.addEventListener("pharma:apply-update", onApply);
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((r) => {
      reg = r;
      if (r.waiting && navigator.serviceWorker.controller) offer(r.waiting);
      r.addEventListener("updatefound", () => {
        const next = r.installing;
        next?.addEventListener("statechange", () => {
          if (next.state === "installed" && navigator.serviceWorker.controller) offer(next);
        });
      });
      look();
      // A phone that stays open all day still learns about a deploy: the worker is asked every
      // quarter of an hour, and again whenever the app comes back to the screen.
      const beat = window.setInterval(() => reg?.update().catch(() => {}), 15 * 60 * 1000);
      window.addEventListener("pagehide", () => window.clearInterval(beat), { once: true });
    }).catch(() => {});
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onTaken);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pharma:apply-update", onApply);
    };
  }, []);

  async function install() {
    const event = prompt.current;
    if (!event) return;
    setState("installing");
    await event.prompt();
    const { outcome } = await event.userChoice;
    prompt.current = null;
    if (outcome === "accepted") setState("installed");
    else later();
  }

  function later() {
    try { localStorage.setItem(DISMISSED, "1"); } catch {}
    setState("dismissed");
  }

  function applyUpdate() {
    window.dispatchEvent(new Event("pharma:apply-update"));
    waiting?.postMessage({ type: "SKIP_WAITING" });
  }

  const show = state === "available" || state === "instructions" || state === "installing";

  // A banner pinned over the top of the page sits on top of anything centred in the viewport -
  // the sale window and the payment step put their own header underneath it. Publish the height
  // those banners actually take, so those windows centre in the space that is free.
  useEffect(() => {
    const apply = () => {
      const bottom = [...document.querySelectorAll(".pwa-banner")]
        .filter((el) => getComputedStyle(el).position === "fixed")
        .map((el) => el.getBoundingClientRect().bottom)
        .reduce((a, b) => Math.max(a, b), 0);
      document.documentElement.style.setProperty("--pwa-top", `${Math.max(0, Math.round(bottom))}px`);
    };
    apply();
    const t = window.setTimeout(apply, 160);
    return () => { window.clearTimeout(t); };
  }, [show, waiting]);

  return (
    <>
      {show ? (
        <div className="no-print pwa-banner" role="region" aria-label={text.title} data-testid="install-banner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={40} height={40} className="rounded-xl pwa-banner-icon" />
          <div className="min-w-0 flex-1">
            {/* A phone gets the short line: the offer is one row there, not a paragraph. */}
            <div className="text-sm font-semibold whitespace-nowrap"><span className="hidden sm:inline">{text.title}</span><span className="sm:hidden">{text.short}</span></div>
            <div className="text-xs opacity-75 pwa-banner-sub">
              {state === "instructions" ? (isIos() ? text.ios : text.other) : text.body}
            </div>
          </div>
          {state !== "instructions" ? (
            <button type="button" className="btn-primary btn-sm" onClick={install} disabled={state === "installing"} data-testid="install-app">
              {state === "installing" ? text.installing : text.install}
            </button>
          ) : null}
          <button type="button" className="btn-ghost btn-sm" onClick={later} data-testid="install-later">{text.later}</button>
        </div>
      ) : null}
      {waiting ? (
        <div className="pwa-banner no-print fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-2 text-[12.5px] font-semibold text-white shadow-lg"
             role="status" data-testid="sw-update">
          <span>{text.update}</span>
          <button type="button" className="rounded-lg bg-white/15 px-3 py-1.5" onClick={applyUpdate}>{text.reload}</button>
        </div>
      ) : null}
    </>
  );
}
