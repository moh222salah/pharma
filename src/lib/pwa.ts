"use client";

/** Ask the service worker to do something with its caches and wait for it, briefly. A page with
    no worker (first visit, unsupported browser) resolves at once. */
export function tellWorker(message: { type: string; urls?: string[] }, timeout = 4000): Promise<void> {
  const worker = typeof navigator === "undefined" ? null : navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve();
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(resolve, timeout);
    channel.port1.onmessage = () => { window.clearTimeout(timer); resolve(); };
    worker.postMessage(message, [channel.port2]);
  });
}

/** Stored screens belong to whoever opened them: dropped on sign-out, sign-in and view-as. Done
    from the page itself, so it also works while an older worker is still in control. The unsent
    operations live in IndexedDB and are never touched from here. */
export async function clearPrivatePages(): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.endsWith("-pages")).map((k) => caches.delete(k)));
  } catch { /* storage refused (private mode): there is nothing stored to drop */ }
}
