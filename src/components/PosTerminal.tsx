"use client";

import { createPortal } from "react-dom";
import { FormArt, formHue } from "./FormArt";
import { nextReceiptNo } from "@/lib/receipt-no";
import { TOP_CATEGORIES, topCategory } from "@/lib/categories";
import { bilingual, bilingualFirst } from "@/lib/lexicon";
import { splitName } from "@/lib/names";
import { scanVariants } from "@/lib/scan";
import { isWedgeBurst, wedgeCharacter } from "@/lib/barcode-wedge";

/* A tile with no photograph gets a designed cover, not a grey box with a glyph: the dosage form
   the shelf is organised by, set in the panel's own gradient. It is information, not a placeholder. */
/** A name cut at the last whole word inside the budget, so no tile shows half a word and an ellipsis. */
function clampWords(text: string, max: number) {
  const t = (text ?? "").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.55 ? cut.slice(0, space) : cut).trim()}…`;
}

/** A Latin name inside an Arabic line moves its final full stop to the front — «.anusol supp» —
    so the stop is trimmed and a Latin name is isolated and read left to right. */
function tileName(raw: string) {
  return (raw ?? "").replace(/[\s.]+$/, "");
}
const isLatin = (s: string) => /[A-Za-z]/.test(s) && !/[\u0600-\u06FF]/.test(s);

type SortKey = "default" | "name" | "price_asc" | "price_desc" | "expiry";
const SORT_LABEL: Record<SortKey, string> = {
  default: "sort_default", name: "sort_name", price_asc: "sort_price_asc",
  price_desc: "sort_price_desc", expiry: "sort_expiry",
};
// The phone rail is one line: the full label would clip to a bare chevron, so the
// same choice is named in a word that fits and the full name returns from sm up.
const SORT_LABEL_S: Record<SortKey, string> = {
  default: "sort_default_s", name: "sort_name_s", price_asc: "sort_price_asc_s",
  price_desc: "sort_price_desc_s", expiry: "sort_expiry_s",
};

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { fmtClock12, fmtDate } from "@/lib/dates";
import { HeroDecor, HeroRail, TypingPlaceholder } from "@/components/PosHeroDecor";
import { egp, num, round2 } from "@/lib/money";
import { fmtTime } from "@/lib/dates";
import { t, type Dict } from "@/lib/i18n";
import type { Catalog, CatalogProduct, CartLine, Locale, PendingSale } from "@/lib/types";
import { failedSales, getMeta, listOutbox, loadCatalog, pendingCount, queueCashMove, queueReturn, queueSale, queueShiftClose, retrySale, setMeta } from "@/lib/offline";
import { deviceId } from "@/lib/device";
import { flushOutbox, refreshCatalog } from "@/lib/sync-client";
import { ReceiptBody, receiptHtml } from "./Receipt";
import { CameraScan } from "./CameraScan";
import { receiptContact } from "@/lib/shop-settings";
import { receiptJobBase64, saleLines, sendViaUsb } from "@/lib/receipt-raster";
import { fromBase64 } from "@/lib/escpos";
import { Icon } from "./Icon";

const REASON_KEY: Record<string, string> = {
  credit_needs_customer: "reason_credit_needs_customer",
  empty_sale: "reason_empty_sale",
  bad_line: "reason_bad_line",
  missing_branch: "reason_missing_branch",
  missing_client_id: "reason_missing_client_id",
  seq_taken: "reason_seq_taken",
  total_mismatch: "reason_total_mismatch",
  bad_discount: "reason_bad_discount",
  payment_short: "reason_payment_short",
  product_not_found: "reason_product_not_found",
  no_open_shift: "reason_no_open_shift",
  shift_not_open: "reason_shift_not_open",
};
function reasonText(code: string | undefined, key: (k: keyof Dict) => string) {
  const k = (code ? REASON_KEY[code] : undefined) as keyof Dict | undefined;
  return k ? key(k) : key("reason_unknown");
}

export function PosTerminal({ locale, shopLabel, cashierName, branchId, seesStock = true, canPickBatch = false, canPrescribe = false, canOpenShift = false, canHold = false, canDirectSale = false }: { locale: Locale; shopLabel: string; cashierName: string; branchId: string; seesStock?: boolean; canPickBatch?: boolean; canPrescribe?: boolean; canHold?: boolean; canOpenShift?: boolean; canDirectSale?: boolean }) {
  const key = (k: keyof Dict) => t(locale, k);
  // The band's light is driven by where the pointer is, not by a loop. One rAF per frame at most,
  // and only transforms are written, so the shelf underneath never repaints for it.
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageFrame = useRef<number | null>(null);
  const placeLight = (x: number, y: number) => {
    const el = stageRef.current;
    if (!el || stageFrame.current !== null) return;
    stageFrame.current = requestAnimationFrame(() => {
      stageFrame.current = null;
      const r = el.getBoundingClientRect();
      const px = Math.max(0, Math.min(r.width, x));
      const py = Math.max(0, Math.min(r.height, y));
      el.style.setProperty("--lx", `${Math.round(px - 240)}px`);
      el.style.setProperty("--ly", `${Math.round(py - 240)}px`);
      el.style.setProperty("--mx", `${Math.round(px)}px`);
      el.style.setProperty("--my", `${Math.round(py)}px`);
      el.style.setProperty("--mxp", `${((px / r.width) * 100).toFixed(2)}%`);
      el.style.setProperty("--gx", `${((px / r.width - 0.5) * 10).toFixed(2)}px`);
      el.style.setProperty("--gy", `${((py / r.height - 0.5) * 10).toFixed(2)}px`);
    });
  };
  const onStageMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el || e.pointerType === "touch") return;
    const r = el.getBoundingClientRect();
    el.dataset.live = "1";
    placeLight(e.clientX - r.left, e.clientY - r.top);
  };
  const onStagePress = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.dataset.live = "1";
    placeLight(e.clientX - r.left, e.clientY - r.top);
  };
  const onStageLeave = () => {
    const el = stageRef.current;
    if (el) delete el.dataset.live;
  };
  const [mounted, setMounted] = useState(false);
  // The band's clock is the device's own time, not the server's: it is set on mount (so the server
  // and the first paint never disagree) and then follows the minute while the screen stays open.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const tick = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(tick);
  }, []);
  const clock = now
    ? {
        date: new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long" }).format(now),
        time: new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { hour: "numeric", minute: "2-digit", hour12: true }).format(now),
      }
    : null;
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  // The branch's own stored name, read once and used by both the band's name slot and its branch line.
  const branchName = catalog
    ? (locale === "ar" ? catalog.branch_name_ar : (catalog.branch_name_en || catalog.branch_name_ar)) ?? ""
    : "";
  const [fromCache, setFromCache] = useState(false);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [stock, setStock] = useState<Record<string, number>>({});
  const [shift, setShift] = useState<{ id: string; opened_at?: string; opening_cash?: number; local?: boolean } | null>(null);
  const [openingCash, setOpeningCash] = useState("");
  const [counted, setCounted] = useState("");
  const [method, setMethod] = useState<"cash" | "card" | "wallet" | "credit">("cash");
  const [customerId, setCustomerId] = useState("");
  const [cust, setCust] = useState<{ id: string; name: string; phone: string | null; points: number; last_purchase: string | null; outstanding: number } | null>(null);
  const [custQ, setCustQ] = useState("");
  const [custHits, setCustHits] = useState<{ id: string; name: string; phone: string | null; points: number }[]>([]);
  const [redeem, setRedeem] = useState("");
  const [loyalty, setLoyalty] = useState<{ earn_per_point_egp: number; point_value_egp: number; max_redeem_percent: number } | null>(null);
  const [newCustomer, setNewCustomer] = useState({ name: "", phone: "" });
  const [scan, setScan] = useState("");
  const [rx, setRx] = useState({ no: "", doctor: "" });
  /* A held invoice is the counter's own memory, not the server's: it is a basket in the middle of a
     sale, so it lives on the device and survives a reload. Holding used to empty the cart and lose
     it, which is a clear button wearing the word "hold". */
  type Held = { id: string; at: number; cart: CartLine[]; rx: { no: string; doctor: string }; customerId: string };
  const [held, setHeld] = useState<Held[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("pharma-held");
      if (raw) setHeld(JSON.parse(raw));
    } catch {}
  }, []);
  const saveHeld = (next: Held[]) => {
    setHeld(next);
    try { localStorage.setItem("pharma-held", JSON.stringify(next)); } catch {}
  };
  const holdCurrent = () => {
    if (!cart.length) return;
    saveHeld([{ id: `${Date.now()}`, at: Date.now(), cart, rx, customerId }, ...held].slice(0, 20));
    setCart([]);
    setRx({ no: "", doctor: "" });
    setCustomerId("");
  };
  const resumeHeld = (id: string) => {
    const entry = held.find((h) => h.id === id);
    if (!entry) return;
    setCart(entry.cart);
    setRx(entry.rx);
    setCustomerId(entry.customerId);
    saveHeld(held.filter((h) => h.id !== id));
  };
  const [tab, setTab] = useState<string>("all");
  const [shown, setShown] = useState(60);
  // The till opens alphabetically: a cashier looks for a name, not for our idea of a shelf. The
  // choice is remembered on this device, so a till that was left on "cheapest first" stays that way.
  const [sort, setSort] = useState<SortKey>("name");
  const [group, setGroup] = useState<string | null>(null);
  const [shiftPanel, setShiftPanel] = useState(false);
  const [menu, setMenu] = useState<"cat" | "group" | "sort" | null>(null);
  const [compact, setCompact] = useState(false);
  // On a phone the rail is one line and every control must still read its value, so the
  // long names give way to the short ones rather than the line breaking into a second row.
  const [narrow, setNarrow] = useState(false);
  const [scanning, setScanning] = useState(false);
  // A scan ends in one of two designed states and never in a toast: the pack is in the basket, or
  // the shop does not carry it and is offered the form with the code already in it.
  const [scanHit, setScanHit] = useState<{ code: string; name: string; qty: number } | null>(null);
  const [scanMiss, setScanMiss] = useState<string | null>(null);
  /** The line a scan just landed on, so the cashier's eye is taken to it instead of hunting. */
  const [landedOn, setLandedOn] = useState<string | null>(null);
  const [shiftSheet, setShiftSheet] = useState(false);
  const sortLabel = (k: SortKey) => key(SORT_LABEL[k] as Parameters<typeof key>[0]);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("pharma-sort") as SortKey | null;
      if (stored && stored in SORT_LABEL) setSort(stored);
    } catch { /* a till with storage blocked simply opens alphabetical */ }
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem("pharma-sort", sort); } catch { /* nothing to remember */ }
  }, [sort]);
  const [cartOpen, setCartOpen] = useState(false);
  /** Owner or admin only: a sale rung outside any shift, marked as such on the record. */
  const [directSale, setDirectSale] = useState(false);
  // The window closes on a movement, not on a cut: the panel runs its exit for a fifth of a
  // second and only then leaves the page.
  const [cartClosing, setCartClosing] = useState(false);
  // The laptop's cart row stops at the side menu instead of running under it, so it reads the
  // menu's live width rather than assuming one (the rail folds).
  const [railW, setRailW] = useState(0);
  useEffect(() => {
    const rail = document.querySelector<HTMLElement>("aside.side");
    if (!rail) return;
    const read = () => {
      const w = Math.round(rail.getBoundingClientRect().width);
      setRailW(w);
      document.documentElement.style.setProperty("--rail-w", `${w}px`);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(rail);
    return () => ro.disconnect();
  }, []);
  const closeCart = () => {
    setCartClosing(true);
    window.setTimeout(() => { setCartOpen(false); setCartClosing(false); }, 190);
  };
  const [paid, setPaid] = useState("");
  const [discount, setDiscount] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [ref, setRef] = useState("");
  // The sale's one number: made when the payment step opens, held until the sale is done.
  const [refNo, setRefNo] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  // Sales the server refused. They are money on the counter: they stay on the screen until the
  // cashier corrects them, and the cashier never reports them as synced.
  const [refused, setRefused] = useState<PendingSale[]>([]);
  const [refusedOpen, setRefusedOpen] = useState(false);
  const [lastSale, setLastSale] = useState<PendingSale | null>(null);
  // A receipt is a promise the shop has taken money, not a promise the server has heard. When the
  // sale is still on this device the paper says so, so a red light is not the only clue.
  const [saleOnDevice, setSaleOnDevice] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expense, setExpense] = useState<{ open: boolean; amount: string; reason: string }>({ open: false, amount: "", reason: "" });
  const searchRef = useRef<HTMLInputElement>(null);
  // The last thing a cashier touches before taking money must never be cut by the footer: when the
  // window opens, the tendered field is brought fully into view if it straddles the fold.
  const paidRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!payOpen) return;
    const t = setTimeout(() => paidRef.current?.scrollIntoView({ block: "nearest" }), 60);
    return () => clearTimeout(t);
    // The shift is a dependency too: the method tiles arrive when it opens, and the field must stay
    // whole in the body as they come in rather than being pushed under the fold.
  }, [payOpen, method, shift]);
  const scanRef = useRef({ buffer: "", startedAt: 0, last: 0, maxGap: 0 });
  const scanHitTimer = useRef<number | undefined>(undefined);

  // A scan that landed takes the eye to its own line: the basket opens on it and the line marks
  // itself once, then the mark goes away so the next pack is not read through an old highlight.
  useEffect(() => {
    if (!landedOn || !cartOpen) return;
    const id = window.setTimeout(() => {
      document.querySelector("[data-landed]")?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 220);
    const clear = window.setTimeout(() => setLandedOn(null), 2400);
    return () => { window.clearTimeout(id); window.clearTimeout(clear); };
  }, [landedOn, cartOpen]);

  const applyCatalog = useCallback(async (data: Catalog, shelfOnly = false) => {
    setCatalog(data);
    // Stock the cashier sees is the shelf minus what this device already sold but has not pushed.
    const queued = (await listOutbox()).filter((s) => s.status !== "synced");
    const reserved: Record<string, number> = {};
    for (const sale of queued) {
      for (const line of sale.lines) reserved[line.product_id] = (reserved[line.product_id] ?? 0) + line.qty;
    }
    setStock(Object.fromEntries(data.products.map((p) => [p.id, Math.max(0, p.stock - (reserved[p.id] ?? 0))])));
    // A stored copy may name a drawer that has since closed; only a live answer decides the shift.
    if (shelfOnly) return;
    const s = (data as any).shift;
    if (s) {
      const fact = { id: s.id, opened_at: s.opened_at ?? new Date().toISOString(), opening_cash: Number(s.opening_cash ?? 0) };
      setShift(fact);
      await setMeta("shift", fact);
    } else {
      // The server has no open drawer for this person. A shift kept on the device is only real if
      // the device is actually offline and opened it there; otherwise it is yesterday's leftover,
      // and showing it is how the till claimed a shift since 1:08 AM on a working connection and
      // then had its sales refused for carrying a shift the server never had.
      const local = await getMeta<{ id: string; opened_at: string; opening_cash: number }>("shift");
      if (local && typeof navigator !== "undefined" && !navigator.onLine) {
        setShift({ ...local, local: true });
      } else {
        if (local) await setMeta("shift", null);
        setShift(null);
      }
    }
  }, []);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const stored = await loadCatalog(branchId).catch(() => null);
      if (stored && alive) await applyCatalog(stored, navigator.onLine);
      const fresh = await refreshCatalog(branchId);
      if (!alive) return;
      if (fresh) { await applyCatalog(fresh); setFromCache(false); }
      else {
        const cached = await loadCatalog(branchId);
        if (cached && alive) { await applyCatalog(cached); setFromCache(true); }
      }
      setOnline(navigator.onLine);
      setPending(await pendingCount());
    })();
    const onOnline = async () => {
      setOnline(true);
      // The queue goes first: a sale rung up offline is the shop's money and it lands before any
      // catalogue refresh is attempted.
      await flushOutbox();
      setPending(await pendingCount());
      const fresh = await refreshCatalog(branchId);
      if (fresh) { await applyCatalog(fresh); setFromCache(false); }
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => { alive = false; window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
  }, [applyCatalog, branchId]);

  useEffect(() => {
    if (toast) { const id = window.setTimeout(() => setToast(null), 2600); return () => window.clearTimeout(id); }
  }, [toast]);

  // A sheet that covers the shelf also holds the page still, so a thumb scroll
  // moves the cart and nothing behind it.
  // While the cart, the payment or a sheet is over the page, the floating entry steps aside: a
  // control that floats over a scrim is a control over something the person is already doing.
  useEffect(() => {
    // The payment window is an overlay as much as the cart is, and a message the till puts on
    // screen is one too: the floating entry steps aside for both, so nothing floats over a scrim
    // and a refusal's own sentence is never clipped by a control sitting on top of it.
    window.dispatchEvent(new CustomEvent("pharma:overlay", { detail: Boolean(cartOpen || payOpen || shiftSheet || toast) }));
  }, [cartOpen, payOpen, shiftSheet, toast]);

  useEffect(() => {
    if (!cartOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setCartClosing(true); window.setTimeout(() => { setCartOpen(false); setCartClosing(false); }, 190); } };
    window.addEventListener("keydown", onKey);
    const focusTimer = window.setTimeout(() => {
      const first = document.querySelector<HTMLElement>('[data-testid="pos-cart-close"]');
      first?.focus();
      // The window opens on the top of the sale: a half row cut by the upper edge reads as a
      // broken list, and the first thing a cashier wants is the first thing they rang up.
      document.querySelector<HTMLElement>(".cart-sheet .scroll-y")?.scrollTo({ top: 0 });
    }, 60);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(focusTimer);
    };
  }, [cartOpen]);

  // Thirteen top-level tabs, in the order the shop named them, with the imported group kept as a
  // secondary filter inside the one it belongs to (the map lives in lib/categories.ts).
  const tabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of catalog?.products ?? []) {
      const c = topCategory(p.category);
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return TOP_CATEGORIES.filter((c) => (counts.get(c) ?? 0) > 0).map((c) => [c, counts.get(c)!] as [string, number]);
  }, [catalog]);

  /** The supplier groups that sit inside the open top-level category. */
  const groups = useMemo(() => {
    if (!catalog || tab === "all" || tab === "fav") return [] as [string, number][];
    const counts = new Map<string, number>();
    for (const p of catalog.products) {
      if (topCategory(p.category) !== tab) continue;
      const g = (p.category ?? "").trim();
      if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [catalog, tab]);

  useEffect(() => { setShown(60); setGroup(null); }, [tab, query]);

  useEffect(() => {
    fetch("/api/loyalty/settings").then((r) => r.json()).then((j) => setLoyalty(j.settings ?? null)).catch(() => {});
  }, []);

  useEffect(() => {
    const term = custQ.trim();
    if (term.length < 2) { setCustHits([]); return; }
    const t = setTimeout(() => {
      fetch(`/api/loyalty/customer?q=${encodeURIComponent(term)}`)
        .then((r) => r.json()).then((j) => setCustHits(j.customers ?? [])).catch(() => setCustHits([]));
    }, 180);
    return () => clearTimeout(t);
  }, [custQ]);

  async function attachCustomer(id: string) {
    const res = await fetch(`/api/loyalty/customer?id=${encodeURIComponent(id)}`);
    const json = await res.json();
    if (json.customer) { setCust(json.customer); setCustomerId(json.customer.id); setCustQ(""); setCustHits([]); }
  }

  // The active indicator is measured from the chip it belongs to, so it slides between chips
  // instead of blinking from one to the other, and it follows the rail's own scroll.

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // The band compacts once the shelf starts to scroll under it, and comes back at the top.
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // A cashier works without a mouse: "/" reaches the search from anywhere, Escape empties it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (e.key === "/" && !typing) { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "Escape" && typing) setQuery("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const filtered = useMemo(() => {
    const all = catalog?.products ?? [];
    const byTab =
      tab === "all" ? all
      : tab === "fav" ? all.filter((p) => p.favourite)
      : all.filter((p) => topCategory(p.category) === tab && (!group || (p.category ?? "") === group));
    const q = query.trim().toLowerCase();
    if (!q) return byTab;
    // A search or a scanned barcode looks through the whole catalogue, not only the open tab:
    // a cashier scanning an item that is not a favourite must still find it.
    return all.filter((p) => [p.name_ar, p.name_en, p.sku, p.barcode ?? ""].some((v) => v.toLowerCase().includes(q)));
  }, [catalog, query, tab, group]);

  /** The order the cashier asked for, applied to whatever the search and the chips left. */
  const ordered = useMemo(() => {
    const rows = [...filtered];
    if (sort === "name") rows.sort((a, b) => (locale === "ar" ? a.name_ar : a.name_en).localeCompare(locale === "ar" ? b.name_ar : b.name_en, "ar"));
    // An item with no selling price sorts last on a price sort rather than pretending to be free.
    const at = (v: number | null) => (v == null ? Number.POSITIVE_INFINITY : v);
    if (sort === "price_asc") rows.sort((a, b) => at(a.price) - at(b.price));
    if (sort === "price_desc") rows.sort((a, b) => (b.price == null ? -1 : b.price) - (a.price == null ? -1 : a.price));
    if (sort === "expiry") rows.sort((a, b) => {
      const ea = Math.min(...a.batches.map((x) => new Date(x.expiry_date).getTime()), Infinity);
      const eb = Math.min(...b.batches.map((x) => new Date(x.expiry_date).getTime()), Infinity);
      return ea - eb;
    });
    return rows;
  }, [filtered, sort, locale]);

  const totals = useMemo(() => {
    const subtotal = round2(cart.reduce((s, l) => s + l.qty * l.unit_price, 0));
    const tax = round2(cart.reduce((s, l) => s + (l.qty * l.unit_price * l.tax_rate) / 100, 0));
    const disc = Math.min(round2(Number(discount) || 0), subtotal);
    const total = round2(subtotal + tax - disc);
    const paidNum = method === "cash" ? round2(Number(paid) || total) : total;
    return { subtotal, tax, disc, total, paidNum, change: round2(Math.max(0, paidNum - total)) };
  }, [cart, discount, paid, method]);

  /** What the points in the box are worth on this invoice, before anything is applied. The
      balance is a hard clamp: asking for more than the customer holds redeems what they hold. */
  const redeemQuote = (() => {
    const asked = Math.max(0, Math.floor(Number(redeem) || 0));
    if (!loyalty || !cust || !asked) return { asked, points: 0, value: 0, overBalance: false, belowMinimum: false, atCeiling: false };
    const balance = Math.max(0, Math.floor(cust.points));
    const overBalance = asked > balance;
    const points = Math.min(asked, balance);
    const capValue = (totals.total * loyalty.max_redeem_percent) / 100;
    const raw = points * loyalty.point_value_egp;
    const value = Number(Math.min(raw, capValue).toFixed(2));
    const applied = loyalty.point_value_egp > 0 ? Math.floor(value / loyalty.point_value_egp) : 0;
    return {
      asked, points: applied, value: Number((applied * loyalty.point_value_egp).toFixed(2)),
      overBalance, belowMinimum: points > 0 && applied === 0, atCeiling: !overBalance && raw > capValue,
    };
  })();
  const pointsPreview = loyalty && loyalty.earn_per_point_egp > 0
    ? Math.floor(Math.max(0, totals.total - totals.tax - redeemQuote.value) / loyalty.earn_per_point_egp) : 0;


  /** The star answers at once; if the server says no, it goes back and says so. */
  async function toggleFavourite(product: CatalogProduct) {
    const next = !product.favourite;
    const mark = (value: boolean) => setCatalog((c) => c && { ...c, products: c.products.map((p) => (p.id === product.id ? { ...p, favourite: value } : p)) });
    mark(next);
    try {
      const res = await fetch("/api/products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: product.id, favourite: next }) });
      if (!res.ok) throw new Error();
      setToast(key(next ? "fav_added" : "fav_removed"));
    } catch {
      mark(!next);
      setToast(key("fav_failed"));
    }
  }

  function firstBatch(product: CatalogProduct) {
    const today = new Date().toISOString().slice(0, 10);
    const batches = [...product.batches]
      .filter((b) => b.qty_on_hand > 0 && !b.expired && (!b.expiry_date || b.expiry_date >= today))
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
    return batches[0] ?? null;
  }

  // A barcode reader types digits faster than a person. Keys are read from event.code,
  // which is the physical key, so the digits land the same on an Arabic layout.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? "";
      const isSearch = target?.matches('[data-testid="pos-search"]') ?? false;
      if ((["INPUT", "TEXTAREA", "SELECT"].includes(tag) && !isSearch) || target?.isContentEditable) return;
      const now = performance.now();
      const previous = scanRef.current.last;
      const gap = previous ? now - previous : 0;
      const char = wedgeCharacter(e);
      if (char !== null && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!scanRef.current.buffer || gap > 85) {
          scanRef.current.buffer = char; scanRef.current.startedAt = now; scanRef.current.maxGap = 0;
        } else {
          scanRef.current.buffer += char; scanRef.current.maxGap = Math.max(scanRef.current.maxGap, gap);
        }
        scanRef.current.last = now;
        if (!isSearch) e.preventDefault();
        return;
      }
      if (e.key === "Enter" || e.code === "NumpadEnter") {
        const state = scanRef.current;
        const code = state.buffer;
        const burst = isWedgeBurst({ length: code.length, startedAt: state.startedAt, endedAt: now, maxGap: state.maxGap });
        state.buffer = ""; state.startedAt = 0; state.last = 0; state.maxGap = 0;
        if (burst) {
          e.preventDefault(); e.stopImmediatePropagation();
          setScan(""); setQuery("");
          scanIntoCart(code);
        }
        return;
      }
      if (e.key === "Escape") {
        scanRef.current.buffer = ""; scanRef.current.startedAt = 0; scanRef.current.last = 0; scanRef.current.maxGap = 0;
        setScan(""); setCartOpen(false);
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [catalog, stock, cart]);

  // The search box takes the caret on a laptop, where it is the scanner's landing place.
  // On a phone it must not, or the keyboard rises over the shelf before he has touched anything.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      searchRef.current?.focus({ preventScroll: true });
    }
  }, []);

  function scanIntoCart(code: string): boolean {
    if (!catalog) return false;
    // The same lookup the items screen uses: the code as printed, then the neighbouring forms a
    // carton bar may carry, so a pack that is in the catalogue is never reported missing.
    const forms = scanVariants(code).map((c) => c.toLowerCase());
    const product = catalog.products.find((p) =>
      forms.includes(String(p.barcode ?? "").toLowerCase()) || forms.includes(String(p.sku ?? "").toLowerCase()));
    if (!product) {
      setScanMiss(code);
      setScanHit(null);
      return false;
    }
    addToCart(product, true);
    const inCart = cart.filter((l) => l.product_id === product.id).reduce((n, l) => n + l.qty, 0) + 1;
    setScanMiss(null);
    setLandedOn(product.id);
    setScanHit({ code, name: locale === "ar" ? product.name_ar : product.name_en, qty: inCart });
    window.clearTimeout(scanHitTimer.current);
    scanHitTimer.current = window.setTimeout(() => setScanHit(null), 3200);
    return true;
  }

  /* A tap on a card is a selection, not a scan. The search box keeps what the cashier typed
     and the phone's keyboard stays down; only a barcode scan or Enter in the search field
     puts the caret back where the next scan lands. */
  function addToCart(product: CatalogProduct, refocusSearch = false) {
    // A basket is never blocked: the shift is enforced at collection, where the payment step
    // opens one in a tap. A shelf that refuses to sell is a broken cashier at the counter.
    if (product.price == null) { setToast(`${key("price_needs_your_price")} — ${locale === "ar" ? product.name_ar : product.name_en}`); return; }
    const available = stock[product.id] ?? 0;
    const inCart = cart.filter((l) => l.product_id === product.id).reduce((s, l) => s + l.qty, 0);
    if (available - inCart <= 0) {
      // Stock that is here but out of date is not a missing item: a cashier told "unavailable"
      // goes hunting for a box that is on the shelf, so the refusal names the expiry instead.
      const today = new Date().toISOString().slice(0, 10);
      const stale = (product.expired_qty ?? 0) > 0 || product.batches.some((b) => b.qty_on_hand > 0 && (b.expired || (b.expiry_date && b.expiry_date < today)));
      setToast(`${key(stale ? "batch_expired_only" : "out_of_stock")} — ${locale === "ar" ? product.name_ar : product.name_en}`);
      return;
    }
    const batch = firstBatch(product);
    setCart((prev) => {
      const existing = prev.find((l) => l.product_id === product.id);
      if (existing) return prev.map((l) => (l === existing ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, {
        key: `${product.id}-${batch?.id ?? "none"}`,
        product_id: product.id, batch_id: batch?.id ?? null,
        name_ar: product.name_ar, name_en: product.name_en,
        qty: 1, unit_price: product.price ?? 0, tax_rate: product.tax_rate,
      }];
    });
    if (refocusSearch) {
      setQuery("");
      searchRef.current?.focus();
    }
  }

  function pickBatch(lineKey: string, batchId: string) {
    setCart((prev) => prev.map((l) => (l.key === lineKey ? { ...l, batch_id: batchId || null } : l)));
  }

  function changeQty(lineKey: string, delta: number) {
    setCart((prev) => prev.map((l) => (l.key === lineKey ? { ...l, qty: l.qty + delta } : l)).filter((l) => l.qty > 0));
  }

  async function openShift() {
    setBusy(true);
    const cash = Number(openingCash) || 0;
    try {
      const res = await fetch("/api/shifts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open", branch_id: branchId, opening_cash: cash }),
      });
      if (res.ok) {
        const data = await res.json();
        const fact = { id: data.shift_id, opening_cash: cash, opened_at: new Date().toISOString() };
        await setMeta("shift", fact);
        setShift(fact);
        setToast(key("shift_open"));
      } else setToast(key("error_generic"));
    } catch {
      // Offline: the shift opens on the device and travels with the first sale.
      const local = { id: crypto.randomUUID(), opened_at: new Date().toISOString(), opening_cash: cash };
      await setMeta("shift", local);
      setShift({ ...local, local: true });
      setToast(key("shift_open"));
    } finally { setBusy(false); }
  }

  /** The drawer is closed where it is opened: the same window, with the counted cash the shifts
      page asks for, so the variance is real and nobody is sent to another page to finish. */
  async function closeShift() {
    setBusy(true);
    const countedCash = Number(counted) || 0;
    try {
      const res = await fetch("/api/shifts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close", counted_cash: countedCash }),
      });
      if (res.ok) {
        await setMeta("shift", null);
        setShift(null);
        setShiftSheet(false);
        setToast(key("shift_closed_ok"));
      } else setToast(key("error_generic"));
    } catch {
      // No connection: the close is recorded on the device and pushed with the queue.
      await queueShiftClose({ client_id: crypto.randomUUID(), action: "close", counted_cash: countedCash, notes: "" });
      await setMeta("shift", null);
      setShift(null);
      setShiftSheet(false);
      setToast(key("shift_closed_offline"));
    } finally { setBusy(false); }
  }

  /** Collection is only valid when the money is accounted for: cash covers the total and a credit
      sale names the customer. A card or wallet approval number is the terminal's, it is optional,
      and it never holds a sale up. */
  const payValid =
    method === "cash" ? (paid.trim() === "" || Number(paid) >= totals.total)
    : method === "credit" ? Boolean(customerId || newCustomer.name.trim())
    : true;

  // One number per sale, taken from the branch's own daily sequence the moment the payment step
  // opens: PH-B1-26122026-001. It is the server's number, so the sheet, the list and the paper
  // cannot disagree, and two tills opening a sheet in the same second get two different numbers.
  // Offline there is no server to ask, so the number is made here and the commit replaces it.
  const reservation = useRef<{ seq: number; day: string } | null>(null);
  const soldRef = useRef(false);
  useEffect(() => {
    if (!payOpen) { if (refNo) setRefNo(null); return; }
    if (refNo) return;
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/sales/next-no", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ branch_id: branchId }),
        });
        if (res.ok) {
          const json = await res.json();
          if (alive && json?.receipt_no) {
            reservation.current = { seq: Number(json.seq), day: String(json.day) };
            setRefNo(json.receipt_no);
            return;
          }
        }
      } catch { /* offline: fall through to the local number */ }
      if (alive) setRefNo(nextReceiptNo(catalog?.pharmacy_code ?? "PH", catalog?.branch_code ?? "B1"));
    })();
    return () => { alive = false; };
  }, [payOpen, refNo, branchId, catalog?.pharmacy_code, catalog?.branch_code]);

  // A sheet closed without a sale gives its number back, so a change of mind leaves no hole in
  // the day's sequence. A sale keeps it: the number on the paper is the number in the ledger.
  useEffect(() => {
    if (payOpen) { soldRef.current = false; return; }
    const held = reservation.current;
    if (!held) return;
    reservation.current = null;
    if (soldRef.current) return;
    void fetch("/api/sales/next-no", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branch_id: branchId, release: held }),
    }).catch(() => {});
  }, [payOpen, branchId]);

  useEffect(() => {
    let alive = true;
    const load = async () => { const rows = await failedSales(); if (alive) setRefused(rows); };
    load();
    const onSync = () => { load(); };
    window.addEventListener("pharma:sync", onSync);
    window.addEventListener("pharma:queued", onSync);
    const id = window.setInterval(load, 8000);
    return () => { alive = false; window.clearInterval(id); window.removeEventListener("pharma:sync", onSync); window.removeEventListener("pharma:queued", onSync); };
  }, []);

  useEffect(() => {
    if (!payOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPayOpen(false);
      if (e.key === "Enter" && payValid && cart.length && shift && !busy) { e.preventDefault(); void completeSale(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [payOpen, payValid, cart.length, shift, busy]);

  async function completeSale() {
    if (!cart.length || !catalog) return;
    // A direct sale is the owner's own: it needs no drawer, and the server marks it as such so no
    // shift is credited with money it never handled.
    const direct = directSale && canDirectSale;
    // Stopped at the counter: a short payment queued offline would only be refused after the customer left.
    if (method !== "credit" && totals.paidNum < totals.total) { setToast(key("reason_payment_short")); return; }
    if (!shift && !direct) { setToast(key("no_shift_warning")); return; }
    if (method === "credit" && !customerId && !newCustomer.name.trim()) { setToast(key("credit_needs_customer")); return; }
    setBusy(true);
    const offlineNow = !navigator.onLine;
    const sale: PendingSale = {
      client_id: crypto.randomUUID(),
      branch_id: branchId,
      shift_id: direct ? null : shift!.id,
      direct: direct || undefined,
      device_id: deviceId(),
      catalog_fetched_at: catalog.fetched_at,
      shift_opening_cash: shift?.opening_cash ?? 0,
      shift_opened_at: shift?.opened_at ?? new Date().toISOString(),
      created_at: new Date().toISOString(),
      created_offline: offlineNow,
      lines: cart.map((l) => ({
        // Naming a batch is a permission. The till fills in the earliest one for display, so a
        // role without it must not send that back, or the server refuses the whole sale.
        product_id: l.product_id, batch_id: canPickBatch ? l.batch_id : null,
        // Both names travel with the sale: the receipt prints the Arabic name first and the
        // Latin name small beneath it, and neither is lost when the catalogue changes later.
        name_snapshot: `${l.name_ar} ${l.name_en}`.trim(),
        qty: l.qty, unit_price: l.unit_price, tax_rate: l.tax_rate,
        line_total: round2(l.qty * l.unit_price),
        tax_amount: round2((l.qty * l.unit_price * l.tax_rate) / 100),
      })),
      payments: method === "credit"
        ? [{ method: "credit" as const, amount: totals.total }]
        : [{ method: method as "cash" | "card" | "wallet" | "instapay", amount: totals.paidNum }],
      receipt_no: refNo ?? undefined,
      payment_ref: method === "card" ? ref.trim() || undefined : undefined,
      customer_id: customerId || null,
      redeem_points: redeemQuote.points,
      customer_name: !customerId ? (method === "credit" ? newCustomer.name : null) : cust?.name ?? null,
      customer_phone: !customerId ? (method === "credit" ? newCustomer.phone : null) : cust?.phone ?? null,
      prescription_no: rx.no.trim() || null,
      doctor_name: rx.doctor.trim() || null,
      subtotal: totals.subtotal, discount: totals.disc, tax_total: totals.tax,
      total: totals.total, paid_total: totals.paidNum, change_due: totals.change,
      status: "pending", attempts: 0,
    };
    await queueSale(sale);
    // A queued sale asks the engine to drain now: online it lands within the same second, offline
    // it stays queued until the network is back and the online event starts the drain.
    window.dispatchEvent(new CustomEvent("pharma:queued"));
    // The shelf is now short by what was just sold, even before the server hears about it.
    setStock((prev) => {
      const next = { ...prev };
      for (const line of sale.lines) next[line.product_id] = Math.max(0, (next[line.product_id] ?? 0) - line.qty);
      return next;
    });
    setLastSale(sale);
    soldRef.current = true;
    setPayOpen(false);
    setCart([]); setDiscount(""); setPaid(""); setCustomerId(""); setCust(null); setRedeem("");
    setNewCustomer({ name: "", phone: "" });
    setRx({ no: "", doctor: "" });
    setCartOpen(false);
    setPending(await pendingCount());
    if (navigator.onLine) {
      const result = await flushOutbox(); setPending(result.pending);
      // The receipt number is assigned at commit, so the receipt picks it up as soon as the sale
      // lands: the paper carries MOH-000123, not a client id.
      try {
        const res = await fetch(`/api/sales?client_id=${encodeURIComponent(sale.client_id)}&limit=1`);
        const json = await res.json();
        const row = json?.sales?.[0];
        if (row?.receipt_no) setLastSale((prev) => (prev && prev.client_id === sale.client_id ? { ...prev, receipt_no: row.receipt_no } : prev));
      } catch { /* offline: the number arrives with the next sync */ }
    }
    const still = (await listOutbox().catch(() => [])).find((r) => r.client_id === sale.client_id);
    setSaleOnDevice(!!still && still.status !== "synced");
    setToast(offlineNow ? key("sale_saved_offline") : key("sale_saved"));
    setBusy(false);
  }

  async function recordExpense() {
    const amount = Number(expense.amount);
    if (!(amount > 0)) return;
    await queueCashMove({
      client_id: crypto.randomUUID(),
      branch_id: branchId,
      shift_id: shift?.id ?? null,
      kind: "expense",
      amount,
      reason: expense.reason,
      device_id: deviceId(),
    });
    setExpense({ open: false, amount: "", reason: "" });
    setPending(await pendingCount());
    if (navigator.onLine) {
      const result = await flushOutbox();
      setPending(result.pending);
    }
    setToast(key("cash_saved"));
  }

  async function returnLastSale() {
    if (!lastSale) return;
    const line = lastSale.lines[0];
    if (!line) return;
    await queueReturn({
      client_id: crypto.randomUUID(),
      sale_client_id: lastSale.client_id,
      lines: [{ product_id: line.product_id, qty: 1 }],
      reason: "customer return",
      created_offline: !navigator.onLine,
    });
    setPending(await pendingCount());
    if (navigator.onLine) {
      const result = await flushOutbox();
      setPending(result.pending);
    }
    setToast(key("return_queued"));
  }

  async function printLast() {
    if (!lastSale || !catalog) return;
    try {
      const lines = saleLines(lastSale, catalog.receipt.header_ar, catalog.receipt.footer_ar, catalog.branch_name_ar, cashierName, receiptContact(catalog.receipt, { address: catalog.branch_address, phone: catalog.branch_phone }));
      const payload = receiptJobBase64(lines);
      if (await sendViaUsb(fromBase64(payload))) {
        setToast(key("printed_ok"));
        return;
      }
      if (navigator.onLine) {
        const res = await fetch("/api/print/jobs", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            branch_id: branchId, kind: "receipt", ref_type: "sale", ref_id: lastSale.client_id,
            payload, width_dots: 576, terminal_id: deviceId(),
          }),
        });
        if (res.ok) { setToast(key("print_queued")); return; }
      }
    } catch {
      /* fall through to the browser receipt */
    }
    // No printer and no connection: the customer still leaves with a receipt.
    const html = receiptHtml(lastSale, catalog.receipt.header_ar, catalog.receipt.footer_ar, catalog.branch_name_ar, cashierName, receiptContact(catalog.receipt, { address: catalog.branch_address, phone: catalog.branch_phone }));
    const w = window.open("", "_blank", "width=380,height=640");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  }

  /* What the eye sees is what Enter takes: items with stock lead, in the chosen order. */
  // The owner's shelf order leads, then what is on the shelf, then what is not. A seasonal item he
  // has not priced or stocked yet still stands where he put it, and its card says why it cannot sell.
  const pinned = sort === "default" ? ordered.filter((p) => p.sort_order != null) : [];
  const rest = sort === "default" ? ordered.filter((p) => p.sort_order == null) : ordered;
  const shelf = [...pinned, ...rest.filter((p) => (stock[p.id] ?? 0) > 0), ...rest.filter((p) => (stock[p.id] ?? 0) <= 0)];

  if (!catalog) return <div className="card card-pad muted">{key("loading")}…</div>;

  return (
    <>
        {/* One hero band, one rail: the search, the favourites toggle, the category chips and the
            sort control sit on a single 44px baseline, so the shelf starts a fifth of the way down
            the screen instead of a third. It sticks to the top of the shelf and compacts on scroll
            without changing its height, so nothing jumps under the cashier's finger. */}
        <div
          className="phx min-w-0 pb-16"
          data-pos-hero
          data-compact={compact ? "1" : undefined}
          data-groups={groups.length > 1 ? "1" : undefined}
          ref={stageRef}
          onPointerMove={onStageMove}
          onPointerDown={onStagePress}
          onPointerLeave={onStageLeave}
        >
          <HeroDecor />
          <div className="phx-top">
            <span aria-hidden className="phx-tile"><i /></span>
            <h1 className="phx-title"><span data-text={key("nav_pos")}>{key("nav_pos")}</span></h1>
            <HeroRail />
            <div className="phx-info">
              {/* His order: the branch name alone on its line with the shift key beside it, and the
                  shift's own line where the date and the clock used to sit - one thing per line, so
                  nothing on this band can collide with anything else. */}
              {/* The name only when it is the shop's own: with no name stored the slot would repeat
                  the branch line word for word, and a band that says the same thing twice reads as
                  a fault. */}
              {/* His order of 03:42: the brand lives in the bar and nowhere else. This band carries
                  the screen's own title and the shift's state, so the shop's name left it - printing
                  it twice put a second wordmark under the first, over a pane that covered half of it. */}
              {/* His order of 27-12: the branch leaves the hero at every width - the bar carries it on
                  the phone and the shop's name carries it on the laptop. What stays is the shift. */}
              {/* His order of 04:07: the shift is a status element of the hero, not a caption. One
                  glass chip in the shelf controls' own family - a dot, the state in two words, and
                  the time quieter beneath it - and it opens the drawer only where a drawer is that
                  person's to open. The dot is the system's own warning hue (violet), never amber. */}
              {/* His order of 04:37: the band carries today's date and the time of day, live, in one
                  horizontal line - the bare "no shift" caption is gone. The shift state is still
                  said, and only when there is a shift to say it about: a green dot and one word
                  before the clock. The dot is the system's own success hue, never amber. */}
              <button type="button" onClick={() => setShiftSheet(true)} data-testid="pos-shift-chip"
                      aria-label={shift ? key("shift_is_open") : key("open_shift")}
                      title={shift ? key("shift_is_open") : key("open_shift")}
                      className={`phx-statuschip ${shift ? "is-open" : "is-off"}`}>
                {shift ? <span aria-hidden className="phx-statuschip-dot" /> : null}
                <span className="phx-statuschip-text">
                  {shift ? <b data-testid="pos-shift-line">{key("shift_open_state")}</b> : null}
                  {clock ? (
                    <span className="phx-now" data-testid="pos-clock">
                      <span>{clock.date}</span>
                      <span aria-hidden className="phx-now-sep">·</span>
                      {/* Isolated so an Arabic line reads 4:40 ص and never ص 4:40. */}
                      <span key={clock.time} dir="ltr" style={{ unicodeBidi: "isolate" }}>{clock.time}</span>
                    </span>
                  ) : null}
                </span>
              </button>
            </div>
          </div>

          <div className="phx-row">
            <div className="phx-search"
                 onPointerDown={(e) => {
                   const t = e.target as HTMLElement;
                   if (t.closest(".phx-scan") || t.closest(".phx-clear")) return;
                   searchRef.current?.focus({ preventScroll: true });
                 }}>
              {/* His screenshot, exactly: the magnifier at the field's far end, the words on the
                  text side, the barcode tile inset at the other end. Tapping the tile opens the
                  camera; the field still types. */}
              <svg aria-hidden viewBox="0 0 24 24" className="phx-search-ico" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
              {/* His order of 20:05: the words in the box type themselves again, Arabic then
                  English, and a tap anywhere on the field puts the cursor in it. The old overlay
                  of two stacked lines swallowed the tap and read as a still caption. */}
              <div className="phx-inputwrap" onPointerDown={() => searchRef.current?.focus({ preventScroll: true })}>
                <input
                  ref={searchRef}
                  data-testid="pos-search" aria-label={key("scan_title")} dir="auto"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && shelf[0]) addToCart(shelf[0], true); if (e.key === "Escape") setQuery(""); }}
                />
                <TypingPlaceholder target={searchRef} locale={locale} />
              </div>
              {query ? (
                <button type="button" onClick={() => { setQuery(""); searchRef.current?.focus(); }} aria-label={key("clear_cart")}
                        data-testid="pos-search-clear" className="phx-clear">
                  ✕
                </button>
              ) : null}
              <button type="button" className="phx-scan" onClick={() => setScanning(true)}
                      aria-label={key("scan_title")} data-testid="pos-scan-open">
                {/* His order of 20:07: the tile is a light surface with black bars on it and the
                    crimson mark travelling across them - the tile he had before, not white bars on
                    glass. Thick and thin bars, as a real code has. */}
                <svg viewBox="0 0 24 24" aria-hidden className="phx-scan-bars">
                  <defs>
                    <linearGradient id="phxBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0b1220" />
                      <stop offset="100%" stopColor="#1b2740" />
                    </linearGradient>
                  </defs>
                  <g fill="url(#phxBar)">
                    <rect x="4.2" y="3" width="2.9" height="15" rx="0.5" />
                    <rect x="8.6" y="3" width="1.4" height="15" rx="0.4" />
                    <rect x="11.6" y="3" width="2.9" height="15" rx="0.5" />
                    <rect x="16" y="3" width="1.4" height="15" rx="0.4" />
                    <rect x="18.9" y="3" width="0.9" height="15" rx="0.3" />
                  </g>
                </svg>
                <span className="phx-scan-line" aria-hidden />
              </button>
            </div>

              <RailMenu
                testid="pos-category-select" label={key("categories")} open={menu === "cat"} onOpen={(v) => setMenu(v ? "cat" : null)}
                text={tab === "all" || tab === "fav" ? key("all_items") : (bilingual(tab, locale) || tab)}
                // On a phone the chip is a third of the rail, where «كل الأصناف» was caught as
                // «كل الأصنـ...»: the short word says the same thing without the cut.
                shortText={tab === "all" || tab === "fav" ? key("all_short") : tab}
                value={tab === "fav" ? "all" : tab} onPick={(v) => setTab(v)} grow
                options={[
                  { id: "all", label: key("all_items"), count: catalog.products.length, testid: "pos-chip-all" },
                  ...tabs.map(([c, n]) => ({ id: c, label: bilingual(c, locale) || c, count: n, testid: `pos-chip-${c}` })),
                ]}
              />
              {groups.length > 1 ? (
                <RailMenu
                  testid="pos-group-filter" label={key("group_filter")} open={menu === "group"} onOpen={(v) => setMenu(v ? "group" : null)}
                  text={group ? (bilingual(group, locale) || group) : key("group_filter")} value={group ?? ""} onPick={(v) => setGroup(v || null)} grow
                  options={[{ id: "", label: key("all_items") }, ...groups.map(([g, n]) => ({ id: g, label: bilingual(g, locale) || g, count: n }))]}
                />
              ) : null}
              <RailMenu
                testid="pos-sort" label={key("sort")} open={menu === "sort"} onOpen={(v) => setMenu(v ? "sort" : null)}
                text={sortLabel(sort)} shortText={key(SORT_LABEL_S[sort] as Parameters<typeof key>[0])} value={sort} onPick={(v) => setSort(v as SortKey)}
                options={(Object.keys(SORT_LABEL) as SortKey[]).map((k) => ({ id: k, label: sortLabel(k) }))}
              />
          </div>
        </div>

        {shiftSheet ? (
          <ShiftSheet
            locale={locale}
            name={cashierName}
            branch={locale === "ar" ? catalog.branch_name_ar : (catalog.branch_name_en || catalog.branch_name_ar)}
            shift={shift}
            counted={counted}
            setCounted={setCounted}
            onCloseShift={closeShift}
            openingCash={openingCash}
            setOpeningCash={setOpeningCash}
            busy={busy}
            onOpen={async () => { await openShift(); setShiftSheet(false); }}
            onClose={() => setShiftSheet(false)}
          />
        ) : null}

        {/* What the last scan did, in the shop's own language: the pack is in the basket with its
            running quantity, or the shop is offered the form with the code already in it. */}
        {scanHit ? (
          <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] z-[80] mx-auto max-w-md rounded-2xl border border-success/30 bg-bg px-4 py-3 shadow-lg sm:bottom-6"
               role="status" data-testid="pos-scan-hit">
            <div className="flex items-center gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-success/15 text-success" aria-hidden>✓</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{scanHit.name}</p>
                <p className="text-[11.5px] text-muted" dir="ltr">{scanHit.code} · ×{scanHit.qty}</p>
              </div>
              <button type="button" className="text-muted" onClick={() => setScanHit(null)} aria-label={key("close")}>✕</button>
            </div>
          </div>
        ) : null}

        {scanMiss ? (
          <div className={(scanning ? "fixed inset-0 z-[80] flex items-start justify-center bg-ink/40 p-3 pt-[18vh] sm:items-center sm:pt-3"
                                    : "fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 p-3 sm:items-center")}
               role="dialog" aria-modal="true" data-testid="pos-scan-miss">
            {/* While the camera is still open the card sits at the top of the sheet, so the code the
                camera just read stays in sight under it: the cashier must not lose the digits they
                are about to name the item with. */}
            <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-bg shadow-xl">
              <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
                <div>
                  <p className="text-sm font-semibold">{key("scan_new_item")}</p>
                  <p className="mt-1 font-mono text-[13px] tracking-[.08em] text-muted" dir="ltr">{scanMiss}</p>
                </div>
                <button type="button" className="text-muted" onClick={() => setScanMiss(null)} aria-label={key("close")}>✕</button>
              </div>
              <p className="px-4 py-3 text-[12.5px] leading-relaxed text-muted">{key("scan_miss_note")}</p>
              <div className="grid grid-cols-2 gap-2 border-t border-line px-3 py-3">
                <button type="button" className="btn-ghost min-w-0 justify-center text-[12.5px]" onClick={() => { setScanMiss(null); setScanning(true); }} data-testid="pos-scan-again">
                  {key("scan_again")}
                </button>
                <button type="button" className="btn-primary min-w-0 justify-center text-[12.5px]" data-testid="pos-scan-create"
                        onClick={() => {
                          const code = scanMiss;
                          setScanMiss(null);
                          // The form lives on the items screen, so the cashier is taken there with the
                          // code in hand rather than being told to go and find it.
                          window.location.assign(`/${locale}/products?new=${encodeURIComponent(code ?? "")}`);
                        }}>
                  {key("scan_create_item")}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* The camera sheet sits above the page, outside the hero and outside the receipt, and it
            stops its stream the moment it closes. */}
        {scanning ? (
          <CameraScan
            locale={locale}
            onClose={() => { setScanning(false); searchRef.current?.focus({ preventScroll: true }); }}
            continuous
            onCode={(code, source) => {
              // The read carries the rest of the chain itself: a pack the shop carries closes the
              // sheet and opens the basket on its new line; a code it does not carry keeps the sheet
              // open with the card in front of it. Either way the camera is never a dead end.
              const found = scanIntoCart(code);
              if (found) { setScanning(false); setCartOpen(true); }
              else if (source === "manual") { setScanning(false); }
            }}
          />
        ) : null}

      <div className="grid gap-4 pb-40 lg:items-start lg:pb-24">
        <section className="min-w-0">
          {/* The shelf is named once and counted, the way every other list in the app is: what is on
              it right now, and how much of it is on screen. */}
          <div className="mt-3 flex items-baseline justify-between gap-2" data-testid="pos-shelf-head">
            <h2 className="text-[13px] font-extrabold">
              {tab === "all" ? key("all_items") : tab === "fav" ? key("favourites") : tab}
            </h2>
            <span className="text-[11px] tabular-nums text-muted" dir="ltr" data-testid="pos-shelf-count">
              {String(Math.min(shown, filtered.length).toLocaleString("en-GB"))} / {String(filtered.length.toLocaleString("en-GB"))}
            </span>
          </div>
          <div key={`${tab}|${query}|${group ?? ""}`} className="phx-grid stagger mt-1.5 grid grid-cols-2 items-start gap-2.5 pb-24 sm:grid-cols-3 lg:grid-cols-6">
            {shelf.slice(0, shown).map((p) => {
              const left = stock[p.id] ?? 0;
              const inCart = cart.filter((l) => l.product_id === p.id).reduce((n, l) => n + l.qty, 0);
              return (
                <div key={p.id} className="relative min-w-0">
                <button
                  data-testid={`pos-product-${p.sku}`}
                  data-stock={left}
                  onClick={() => addToCart(p)}
                  style={{ "--h": formHue(p.name_ar, p.name_en, p.form, p.category) } as CSSProperties}
                  className={`pos-card press group ${inCart > 0 ? "pos-card-in" : ""}`}
                >
                  <span className="pos-art" data-form-cover>
                    <span className="pos-art-mono" aria-hidden>{(p.name_ar || p.name_en || "؟").trim().charAt(0)}</span>
                    <FormArt names={[p.name_ar, p.name_en, p.form, p.category]} />
                  </span>
                  {inCart > 0 ? <span className="pos-count animate-pop-in" aria-label={`${inCart}`}>{inCart}</span> : null}
                  <span className="mt-1 block min-h-[35px] w-full min-w-0 px-1">
                    {(() => {
                      const nm = tileName(clampWords(locale === "ar" ? splitName(p.name_ar).primary : splitName(p.name_en).primary, 46));
                      return <span dir={isLatin(nm) ? "ltr" : undefined} className="line-clamp-2 min-w-0 text-[13.5px] font-bold leading-[1.28] text-ink">{nm}</span>;
                    })()}
                  </span>
                  {/* The name leads, then one line carries the money and the action together: what
                      the shop reads first is what the pack is and what it costs, on the same line,
                      at the same size. The form and the code follow quietly underneath. */}
                  <span className="pos-row pos-buy-row">
                    <span className="pos-price">{p.price == null ? key("price_needs_your_price") : egp(p.price, locale)}</span>
                    {left <= 0 ? (
                      <span data-testid={`pos-stock-${p.sku}`} className={p.seasonal_demo ? "pos-chip-stock is-season" : "pos-chip-stock is-out"}>
                        {p.seasonal_demo ? key("seasonal_item") : p.expired_qty > 0 ? `${p.expired_qty} ${key("expired_badge")}` : key("out_of_stock")}
                      </span>
                    ) : null}
                    <span className={`pos-add ms-auto ${left <= 0 ? "pos-add-off" : ""}`} aria-hidden>
                      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M3 4h2.2l2.1 10.4a2 2 0 0 0 2 1.6h7.4a2 2 0 0 0 2-1.5L20.5 8H6" />
                        <circle cx="9.5" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" />
                      </svg>
                    </span>
                  </span>
                  <span className="pos-row">
                    <span className="pos-type" title={bilingual(p.category, locale)}>{bilingualFirst([p.form, p.category], locale)}</span>
                    <span className="pos-code-inline">{p.sku}</span>
                  </span>
                </button>
                </div>
              );
            })}
            {!filtered.length ? <div className="col-span-full"><div className="muted">{tab === "fav" && !query ? key("fav_empty") : key("empty_checked")}</div></div> : null}
            {filtered.length ? (
              <div className="col-span-full flex items-center gap-2 py-3 text-[11px] text-muted" data-shelf-end>
                <span className="h-px flex-1 bg-line" aria-hidden />
                {key("shelf_end")} · {filtered.length}
                <span className="h-px flex-1 bg-line" aria-hidden />
              </div>
            ) : null}
          </div>
          {filtered.length > shown ? (
            <div className="mt-2 flex justify-center">
              <button type="button" className="btn btn-sm border border-line bg-surface text-ink hover:bg-surface-2" data-testid="pos-show-more"
                      onClick={() => setShown((n) => n + 60)}>
                {key("load_more")} · {filtered.length - shown}
              </button>
            </div>
          ) : null}
      </section>

      {cartOpen ? <div className="cart-backdrop" onClick={closeCart} aria-hidden data-testid="pos-cart-backdrop" /> : null}
      <aside
        role={cartOpen ? "dialog" : undefined}
        aria-modal={cartOpen ? true : undefined}
        aria-label={key("cart")}
        data-open={cartOpen ? "1" : undefined}
        data-testid="pos-cart-window"
        className={`${cartOpen ? `cart-window${cartClosing ? " is-closing" : ""}${payOpen ? " invisible" : ""}` : "hidden"}`}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-[13px] font-bold text-ink">{key("cart")}</span>
            <span className="rounded-full bg-accent-soft px-2 text-[11px] font-extrabold text-accent tabular-nums" data-testid="pos-cart-count">
              {cart.reduce((n, l) => n + l.qty, 0)}
            </span>
          </div>
          {cart.length ? <button type="button" onClick={() => setCart([])} data-testid="pos-clear-cart"
                  className="ms-auto rounded-lg px-2 py-1 text-[11.5px] font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink">{key("clear_cart")}</button> : null}
          {/* The next pack, without closing the sale: a scan lands in the basket, so the basket is
              where the cashier is when the next one is in their hand. */}
          <button type="button" onClick={() => { closeCart(); window.setTimeout(() => setScanning(true), 200); }}
                  aria-label={key("scan_title")} title={key("scan_title")} data-testid="pos-cart-scan"
                  className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink active:scale-95">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3M7 7v10M10 7v10M13 7v10M16 7v10" />
            </svg>
          </button>
          <button type="button" onClick={closeCart} aria-label={key("close")} data-testid="pos-cart-close"
                  className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink active:scale-95">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className={cartOpen ? "flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3" : "flex min-h-0 flex-1 flex-col gap-3 overflow-hidden"}>

        {refused.length ? (
          <div className="mb-2 shrink-0 rounded-xl border border-danger/40 bg-danger/10 p-2.5" data-testid="pos-refused-banner">
            <button type="button" onClick={() => setRefusedOpen((v) => !v)} className="flex w-full items-center justify-between gap-2 text-start">
              <span className="text-[12px] font-bold text-danger">
                {num(refused.length, locale)} {key("refused_title")}
              </span>
              <span className="text-[11px] font-semibold text-danger underline">{refusedOpen ? key("close") : key("review")}</span>
            </button>
            {refusedOpen ? (
              <ul className="mt-2 space-y-2">
                {refused.map((r) => (
                  <li key={r.client_id} className="rounded-lg border border-line bg-surface p-2" data-testid={`pos-refused-${r.client_id}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold tabular-nums">{egp(r.total, locale)}</span>
                      <span className="text-[10.5px] text-muted">{fmtTime(r.created_at)}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-danger">{reasonText(r.last_error, key)}</div>
                    <div className="mt-1.5 flex gap-1.5">
                      <button type="button" className="btn-ghost btn-sm" data-testid={`pos-refused-fix-${r.client_id}`}
                              onClick={() => {
                                // The sale goes back into the basket with its lines and its money, so the
                                // cashier corrects what the server refused and rings it again.
                                setCart(r.lines.map((l) => ({
                                  key: `${l.product_id}-${l.batch_id ?? "none"}`,
                                  product_id: l.product_id, batch_id: l.batch_id,
                                  name_ar: l.name_snapshot, name_en: "",
                                  qty: l.qty, unit_price: l.unit_price, tax_rate: l.tax_rate,
                                })));
                                setMethod((r.payments?.[0]?.method as typeof method) ?? "cash");
                                setRefusedOpen(false);
                              }}>
                        {key("fix_and_rering")}
                      </button>
                      <button type="button" className="btn-ghost btn-sm" data-testid={`pos-refused-retry-${r.client_id}`}
                              onClick={async () => { await retrySale(r.client_id); setRefused(await failedSales()); window.dispatchEvent(new CustomEvent("pharma:queued")); }}>
                        {key("send_again")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="card card-pad flex min-h-0 flex-1 flex-col [&::before]:hidden">
          {/* No grab handle: the cart is a window inside the till now, not a sheet that came up
              from the bottom edge, and a handle would promise a drag that does not exist. */}

          {/* Everything a cashier touches scrolls here, basket included, so the money and the pay
              control below can hold the bottom of the pane however long the sale gets. */}
          <div className="scroll-y -me-1 mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto pe-1">
          {!cart.length ? (
            <div className="flex flex-col items-center gap-1 py-2 text-center">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-surface-2 text-muted"><Icon name="pos" className="h-4 w-4" /></span>
              <p className="text-sm font-medium">{key("cart_empty")}</p>
              <p className="max-w-[260px] text-xs leading-relaxed text-muted">{key("cart_empty_hint")}</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {cart.map((l, i) => (
                <li key={l.key} style={{ "--i": i } as CSSProperties}
                    className="cart-line card relative overflow-hidden px-3 pb-2 pt-2"
                    data-landed={landedOn === l.product_id ? "true" : undefined}
                    data-cart-line>
                  {/* One quiet accent rule across the head of the line, the same rule the panel
                      heads use: it marks where the line starts and carries no other meaning. */}
                  <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-accent/45" />
                  <div className="flex items-start justify-between gap-2">
                    {/* The same cover the shelf card carries, small: a basket read by name alone is
                        a basket the cashier has to trust; a basket read by picture is one they see. */}
                    <span className="cart-thumb" aria-hidden
                          style={{ "--h": formHue(l.name_ar, l.name_ar, "", "") } as CSSProperties}>
                      <FormArt names={[l.name_ar, l.name_ar]} />
                    </span>
                    <div className="min-w-0 flex-1">
                      {/* Arabic first at the readable size, the Latin name small beneath it, and
                          nothing at all when the two are the same text. */}
                      <div className="line-clamp-2 text-[13px] font-semibold leading-snug">{splitName(l.name_ar).primary}</div>
                      {(() => { const sec = splitName(l.name_ar).secondary; return sec ? <div className="line-clamp-1 text-[10.5px] text-muted" dir="ltr">{sec}</div> : null; })()}
                      <div className="mt-0 text-[11px] leading-tight tabular-nums text-muted">{egp(l.unit_price, locale)} / {l.tax_rate ? `${l.tax_rate}%` : key("unit_price_short")}</div>
                    </div>
                    <button type="button" onClick={() => setCart(cart.filter((x) => x.key !== l.key))}
                            aria-label={key("remove")} data-testid={`pos-remove-${l.product_id}`}
                            className="press-soft -me-1 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-danger">
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
                    </button>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-0.5">
                      <button type="button" onClick={() => changeQty(l.key, -1)} aria-label="minus"
                              className="grid h-9 w-9 place-items-center rounded-lg text-base font-semibold text-muted hover:bg-surface-2"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg></button>
                      <span key={l.qty} className="qty-pop w-7 text-center text-sm font-semibold tabular-nums" data-testid={`pos-qty-${l.product_id}`}>{l.qty}</span>
                      <button type="button" onClick={() => changeQty(l.key, 1)} aria-label="plus"
                              className="grid h-9 w-9 place-items-center rounded-lg text-base font-semibold text-muted hover:bg-surface-2"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 15l6-6 6 6" /></svg></button>
                    </div>
                    <div className="whitespace-nowrap text-end text-[15px] font-bold tabular-nums" dir="ltr">{egp(l.qty * l.unit_price, locale)}</div>
                  </div>
                  {(() => {
                    const product = catalog?.products.find((p) => p.id === l.product_id);
                    const batches = (product?.batches ?? []).filter((b) => b.qty_on_hand > 0);
                    if (batches.length < 2) return null;
                    // The picker is a permission, not a convenience: without it the line still sells,
                    // on the earliest expiry, and says so instead of quietly hiding the control.
                    if (!canPickBatch) {
                      const first = [...batches].sort((a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime())[0];
                      return (
                        <p className="mt-2 text-[10.5px] text-muted" data-testid={`pos-batch-denied-${l.product_id}`}>
                          {key("batch_choice_denied")} · {first.expiry_date ? fmtDate(first.expiry_date) : key("no_expiry")}
                        </p>
                      );
                    }
                    const today = new Date().toISOString().slice(0, 10);
                    return (
                      <select className="mt-2 block w-full truncate rounded-lg border border-line bg-surface px-2 py-1 text-[11px]"
                              value={l.batch_id ?? ""} aria-label={key("batch")} data-testid={`pos-batch-${l.product_id}`}
                              onChange={(e) => pickBatch(l.key, e.target.value)}>
                        {batches.map((b) => {
                          const days = b.expiry_date ? Math.round((new Date(b.expiry_date).getTime() - Date.now()) / 86400000) : null;
                          // An expired box is not an option: the server refuses it by name, so the
                          // till does not offer it in the first place.
                          const expired = b.expiry_date ? b.expiry_date.slice(0, 10) < today : false;
                          return (
                            <option key={b.id} value={b.id} disabled={expired}>
                              {/* The shelf's numbers and its day counts belong to a stock role: the till
                                  names the batch and that it is sellable, and prints no figure. */}
                              {expired ? `${key("batch_expired_short")} · ` : ""}
                              {seesStock
                                ? <>{b.expiry_date ? `${fmtDate(b.expiry_date)} · ${days} ${key("days_left")}` : key("no_expiry")} · {b.qty_on_hand} {key("stock_left")}</>
                                : <>{b.expiry_date ? fmtDate(b.expiry_date) : key("no_expiry")} · {key("available")}</>}
                            </option>
                          );
                        })}
                      </select>
                    );
                  })()}
                  {(() => {
                    const product = catalog?.products.find((p) => p.id === l.product_id);
                    const open = (product?.batches ?? []).filter((b) => b.qty_on_hand > 0);
                    if (open.length < 2) return null;
                    const fefo = [...open].sort((a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime())[0];
                    if (!l.batch_id || l.batch_id === fefo.id) return null;
                    return (
                      <p className="mt-1 text-[10.5px] text-warn" data-testid={`pos-override-${l.product_id}`}>
                        {key("override_warning")}
                      </p>
                    );
                  })()}
                </li>
              ))}
            </ul>
          )}

            {/* A customer is optional at this counter: anonymous stays the default, and attaching
                one is a search, a name, and the points it carries. */}
            <div className="rounded-xl border border-line bg-surface-2/40 p-2" data-testid="pos-customer-block">
              {cust ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold" data-testid="pos-customer-name">{cust.name}</div>
                      <div className="text-[11px] text-muted tabular-nums" dir="ltr">
                        {cust.phone ?? ""} · {cust.points} {key("points")}
                      </div>
                    </div>
                    <button type="button" className="btn-ghost btn-sm shrink-0" data-testid="pos-customer-detach"
                            onClick={() => { setCust(null); setCustomerId(""); setRedeem(""); }}>{key("change")}</button>
                  </div>
                  <div className="text-[11px] text-muted" data-testid="pos-points-preview">
                    {key("points_earn_preview")} <b className="tabular-nums">{pointsPreview}</b>
                  </div>
                </div>
              ) : (
                <div className="relative">
                  <input className="input h-9" value={custQ} onChange={(e) => setCustQ(e.target.value)}
                         placeholder={key("customer_search")} aria-label={key("customer_search")} data-testid="pos-customer-search" />
                  {custHits.length ? (
                    <ul className="absolute inset-x-0 top-10 z-30 max-h-52 overflow-y-auto rounded-xl border border-line bg-surface shadow-pop">
                      {custHits.map((h) => (
                        <li key={h.id}>
                          <button type="button" onClick={() => attachCustomer(h.id)}
                                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-[12.5px] hover:bg-surface-2">
                            <span className="truncate">{h.name}</span>
                            <span className="shrink-0 text-[11px] text-muted tabular-nums" dir="ltr">{h.phone} · {h.points}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )}
            </div>

            {canPrescribe ? (
              <div className="grid grid-cols-2 gap-2">
                <input className="input" value={rx.no} onChange={(e) => setRx({ ...rx, no: e.target.value })}
                       placeholder={key("prescription_no")} aria-label={key("prescription_no")} data-testid="pos-rx-no" />
                <input className="input" value={rx.doctor} onChange={(e) => setRx({ ...rx, doctor: e.target.value })}
                       placeholder={key("doctor_name")} aria-label={key("doctor_name")} data-testid="pos-rx-doctor" />
              </div>
            ) : (
              /* The field is a permission. A role without it reads why the invoice cannot carry a
                 prescription, instead of finding two inputs that refuse the sale at the end. */
              <p className="rounded-lg bg-surface-2 px-2.5 py-2 text-[11px] text-muted" data-testid="pos-rx-denied">
                {key("rx_denied")}
              </p>
            )}

            {/* Holding or clearing an empty basket is nothing a cashier can use: the pair appears
                with the first line and disappears with the last. */}
            {cart.length ? (
              <div className="flex items-center justify-between gap-2">
                {canHold ? (
                  <button type="button" className="btn-ghost btn-sm flex-1" onClick={holdCurrent} data-testid="pos-hold">
                    {key("hold_cart")}
                  </button>
                ) : (
                  <span className="flex-1 rounded-lg bg-surface-2 px-2 py-1.5 text-[10.5px] text-muted" data-testid="pos-hold-denied">
                    {key("hold_denied")}
                  </span>
                )}
                <button type="button" className="btn-ghost btn-sm flex-1" onClick={() => setCart([])} data-testid="pos-clear-cart-2">
                  {key("clear_cart")}
                </button>
              </div>
            ) : null}

            {/* The parked invoices, oldest last: a counter with a queue needs to see what is waiting. */}
            {held.length ? (
              <div className="rounded-lg border border-line bg-surface-2/60 p-1.5" data-testid="pos-held-list">
                <p className="mb-1 px-1 text-[10.5px] font-bold text-muted">{key("held_invoices")} · {held.length}</p>
                <ul className="space-y-1">
                  {held.map((h) => (
                    <li key={h.id} className="flex items-center justify-between gap-2 rounded-md bg-surface px-2 py-1">
                      <span className="min-w-0 truncate text-[11px]">
                        {locale === "ar" ? (h.cart.length === 1 ? "صنف واحد" : `${h.cart.length} أصناف`) : `${h.cart.length} ${h.cart.length === 1 ? "item" : "items"}`}
                        {" · "}
                        <span dir="ltr">{new Date(h.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                      </span>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => resumeHeld(h.id)} data-testid={`pos-resume-${h.id}`}>
                        {key("resume")}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Only when it is being used: an empty card in the middle of a sale is a hole the
                cashier reads as something that failed to load. */}
            {expense.open ? (
            <div className="card card-pad [&::before]:hidden">
              {true ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input className="input" inputMode="decimal" placeholder={key("amount")} value={expense.amount}
                           onChange={(e) => setExpense({ ...expense, amount: e.target.value })} />
                    <input className="input" placeholder={key("return_reason")} value={expense.reason}
                           onChange={(e) => setExpense({ ...expense, reason: e.target.value })} />
                  </div>
                  <div className="flex gap-2">
                    <button className="btn-primary btn-sm flex-1" data-testid="expense-save" onClick={recordExpense}>{key("save")}</button>
                    <button className="btn-ghost btn-sm" onClick={() => setExpense({ open: false, amount: "", reason: "" })}>{key("cancel")}</button>
                  </div>
                </div>
              ) : null}
            </div>
            ) : null}

            <p className="text-center text-[11px] text-muted">{key("fefo_note")}</p>
            {/* The drawer's own business, kept out of the sale: a cash expense is not a basket
                action and never sat comfortably among them. */}
            <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-muted">
              <span>{online ? key("online_badge") : key("offline_badge")}</span>
              <span data-testid="pos-pending">{pending > 0 ? `${key("pending_badge")} · ${pending}` : key("synced_all")}</span>
              {!expense.open ? (
                <button type="button" className="underline decoration-dotted underline-offset-2 hover:text-ink"
                        onClick={() => setExpense({ ...expense, open: true })} data-testid="cash-expense">
                  {key("cash_expense")}
                </button>
              ) : null}
            </div>
          </div>

          {/* The figure and the control that takes the money, pinned as one block. */}
          <div className="mt-2 shrink-0 border-t border-line pt-2 text-sm">
            {/* Three lines, two columns, one rhythm: every label starts at the same edge and every
                amount ends at the same edge, so the eye reads down the numbers instead of hunting. */}
            <dl className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-[11.5px] text-muted" data-testid="pos-totals">
              <dt>{key("subtotal")}</dt>
              <dd className="text-end tabular-nums" dir="ltr">{egp(totals.subtotal, locale)}</dd>
              <dt>{key("tax")}</dt>
              <dd className="text-end tabular-nums" dir="ltr">{egp(totals.tax, locale)}</dd>
              <dt>
                <label className="flex items-center gap-1.5">
                  <span>{key("discount")}</span>
                  <input className="input h-7 w-16 px-1.5 py-0 text-end text-[11.5px] tabular-nums" inputMode="decimal"
                         value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" aria-label={key("discount")} />
                </label>
              </dt>
              <dd className={"text-end tabular-nums" + (totals.disc > 0 ? " text-danger" : "")} dir="ltr">
                {totals.disc > 0 ? `− ${egp(totals.disc, locale)}` : egp(0, locale)}
              </dd>
            </dl>
            <div className="mt-1 flex items-center gap-2">
              <div className="flex min-w-0 flex-col">
                <span className="text-[10px] font-medium uppercase tracking-wide text-muted">{key("total")}</span>
                <span key={totals.total} className="amount-pop text-xl font-bold leading-none tracking-tight tabular-nums" data-testid="pos-total">{egp(totals.total, locale)}</span>
              </div>
              <button className="btn-primary ms-auto flex h-11 min-w-0 flex-1 justify-center text-[13px] sm:text-sm" onClick={() => setPayOpen(true)}
                      disabled={!cart.length || busy} data-testid="pos-pay-open">
                {key("pay_action")} · {egp(totals.total, locale)}
              </button>
            </div>
          </div>
        </div>
        </div>

        {payOpen && mounted ? createPortal((
          <div className="cart-window"
               role="dialog" aria-modal="true" aria-label={key("pay_action")} data-testid="pos-pay-sheet">
            <div className="pay-window flex h-full w-full min-w-0 flex-col overflow-hidden">
              {/* The amount due is the anchor of the sheet, on the navy field, the way a cashier
                  reads it across a counter. */}
              <div className="relative shrink-0 px-5 pb-3 pt-4 text-white sm:pb-4 sm:pt-5"
                   style={{ background: "linear-gradient(135deg, #0c234e, #254384)" }}>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-white/70">{key("amount_due")}</span>
                  <button type="button" onClick={() => setPayOpen(false)} aria-label={key("close")}
                          className="grid h-9 w-9 place-items-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white">✕</button>
                </div>
                <div className="mt-1 text-3xl font-bold tracking-tight tabular-nums" dir="ltr">{egp(totals.total, locale)}</div>
                {/* The sale's own number, read-only: the same one the receipt prints and the
                    barcode carries, whichever way the money arrives. */}
                <div className="mt-2 hidden items-center justify-between gap-2 rounded-lg bg-white/10 px-2.5 py-1.5 sm:flex">
                  <span className="text-[11px] text-white/70">{key("sale_ref")}</span>
                  <span data-testid="pos-sale-ref" dir="ltr" className="text-[12.5px] font-bold tabular-nums tracking-wide text-white">{refNo ?? "…"}</span>
                </div>
              </div>
              {!shift ? (
                /* Collection is where the shift matters, so this is where it is opened: the float
                   is entered and one tap opens it, with the sale waiting behind it. */
                <div className="border-b border-line bg-warn/10 px-4 py-3" data-testid="pos-shift-inline">
                  <div className="text-xs font-semibold">{key("no_shift_warning")}</div>
                  <div className="mt-2 flex items-end gap-2">
                    {/* A field with nothing written on it is not a field: the float is named, and the
                        amount it expects is shown as the shape of the number, not as an empty box. */}
                    <label className="min-w-0 flex-1">
                      <span className="mb-1 block text-[11px] font-bold text-muted">{key("opening_cash")}</span>
                      <input className="input w-full" inputMode="decimal" value={openingCash} placeholder="0.00"
                             onChange={(e) => setOpeningCash(e.target.value)} aria-label={key("opening_cash")} data-testid="pos-opening-cash-inline" />
                    </label>
                    <button className="btn-primary shrink-0" onClick={openShift} disabled={busy} data-testid="pos-open-shift-inline">
                      {key("open_shift")}
                    </button>
                  </div>
                </div>
              ) : null}
              <div className="scroll-y min-h-0 flex-1 overflow-y-auto p-4" onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); if (payValid) completeSale(); }
              }}>
                {canDirectSale ? (
                  <button type="button" onClick={() => setDirectSale((v) => !v)} aria-pressed={directSale}
                          data-testid="pos-direct-sale"
                          className={`mt-2 flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-start text-[12px] font-bold transition-colors ${
                            directSale ? "border-accent bg-accent-soft text-ink" : "border-line bg-surface text-muted hover:bg-surface-2"}`}>
                    <span className="flex items-center gap-2">
                      <Icon name="users" className="h-4 w-4" />
                      {key("direct_sale")}
                    </span>
                    <span className={`grid h-5 w-9 place-items-center rounded-full ${directSale ? "bg-accent" : "bg-line"}`}>
                      <span className={`h-4 w-4 rounded-full bg-white transition-transform ${directSale ? "-translate-x-2" : "translate-x-2"}`} />
                    </span>
                  </button>
                ) : null}

                {/* Four methods, each a tile a cashier can hit without reading twice. */}
                {/* Four across at every width: two rows of tiles cost 86px on a phone, and that is
                    exactly the room the tendered field and the change need to sit whole above the
                    confirm bar. Same four buttons, same order, one row. */}
                <div data-testid="pos-methods" className={`grid grid-cols-4 gap-1.5 overflow-hidden transition-[max-height,opacity] duration-200 ease-out sm:gap-2 ${shift || directSale ? "max-h-[120px] opacity-100" : "pointer-events-none max-h-0 opacity-0"}`} role="radiogroup" aria-label={key("payment_method")}>
                  {([
                    ["cash", "pay_cash", "cash"],
                    ["card", "pay_card", "card"],
                    ["wallet", "pay_wallet", "wallet"],
                    ["instapay", "pay_instapay", "transfer"],
                  ] as const).map(([m, label, icon]) => (
                    <button key={m} role="radio" aria-checked={method === m} data-testid={`pos-pay-${m}`}
                            onClick={() => setMethod(m as typeof method)}
                            className={`press flex flex-col items-center gap-1 rounded-2xl border px-1 py-2 text-[10.5px] font-medium transition-colors sm:gap-1.5 sm:px-2 sm:py-3 sm:text-[12px] ${
                              method === m ? "border-accent bg-accent-soft text-ink" : "border-line bg-surface text-muted hover:bg-surface-2"}`}>
                      <Icon name={icon} className="h-5 w-5" />
                      {key(label)}
                    </button>
                  ))}
                </div>

                {cust ? (
                  /* Redemption belongs where the money is decided. The ceiling is drawn: the track is
                     the invoice's maximum redeemable value, the filled part is what these points take
                     off, so a cashier sees the limit instead of reading a sentence about it. */
                  <div className="mt-3 rounded-xl border border-line bg-surface-2/50 p-2.5" data-testid="pos-redeem-block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-muted">{key("redeem_points")}</span>
                      <span className="text-[11px] text-muted tabular-nums">{cust.points} {key("points")}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input className="input h-10 w-24 text-end tabular-nums" inputMode="numeric" value={redeem}
                             onChange={(e) => setRedeem(e.target.value)} aria-label={key("redeem_points")}
                             data-testid="pos-redeem" placeholder="0" />
                      <span className="text-[13px] font-semibold tabular-nums" data-testid="pos-redeem-value" dir="ltr">
                        {egp(redeemQuote.value, locale)}
                      </span>
                    </div>
                    {(() => {
                      const ceiling = loyalty ? (totals.total * loyalty.max_redeem_percent) / 100 : 0;
                      const used = Math.min(ceiling || 1, redeemQuote.value);
                      const pct = ceiling > 0 ? Math.min(100, (used / ceiling) * 100) : 0;
                      return (
                        <div className="mt-2">
                          {/* An RTL surface fills from the right: a small redemption is a short bar
                              at the right edge, not a stub at the left. */}
                          <div dir="rtl" className="h-1.5 overflow-hidden rounded-full bg-line" role="presentation">
                            <span className="block h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} data-testid="pos-redeem-track" />
                          </div>
                          {Number(redeem) > 0 ? (
                            <div className="mt-1 flex items-center justify-between text-[10.5px] text-muted">
                              <span>{key("redeem_ceiling")} {egp(ceiling, locale)} · {loyalty?.max_redeem_percent ?? 50}%</span>
                              {redeemQuote.overBalance ? <span className="text-warn" data-testid="pos-redeem-over">{key("redeem_over_balance")}</span>
                                : redeemQuote.belowMinimum ? <span className="text-warn">{key("redeem_minimum")}</span>
                                : redeemQuote.atCeiling ? <span className="text-warn">{key("redeem_capped")}</span> : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })()}
                  </div>
                ) : null}

                {method === "cash" ? (
                  <div className="mt-3">
                    {/* The amounts a hand actually reaches for, and they sit above the field so the
                        field is the last thing in the body: when it scrolls into view, nothing below
                        it is left cut in half by the fold. */}
                    <div data-testid="pos-quick" className={`flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 transition-[max-height,opacity] duration-200 ease-out ${shift || directSale ? "max-h-[60px] opacity-100" : "pointer-events-none max-h-0 opacity-0"}`}>
                      {[
                        { label: key("exact_amount"), value: totals.total.toFixed(2), id: "exact" },
                        ...[50, 100, 200, 500].map((v) => ({ label: String(v), value: String(v), id: String(v) })),
                      ].map((q) => (
                        <button key={q.id} type="button" onClick={() => setPaid(q.value)} data-testid={`pos-quick-${q.id}`}
                                className="btn btn-sm flex-none justify-center whitespace-nowrap border border-line bg-surface px-2 text-[11px] text-ink hover:bg-surface-2 sm:px-3 sm:text-[12px]">
                          {q.label}
                        </button>
                      ))}
                    </div>
                    <label className="mb-1 mt-2 block text-[11px] font-medium text-muted" htmlFor="pos-paid">{key("tendered")}</label>
                    <input id="pos-paid" ref={paidRef} style={{ scrollMarginBlock: "14px" }}
                           className="input h-12 text-end text-lg font-semibold tabular-nums" inputMode="decimal" value={paid}
                           onChange={(e) => setPaid(e.target.value)}
                           placeholder={totals.total.toFixed(2)} aria-label={key("tendered")} data-testid="pos-paid" />
                    {Number(paid || 0) > 0 && Number(paid) < totals.total ? (
                      <p className="mt-1 text-[11px] text-warn">{key("tendered_short")}</p>
                    ) : null}
                  </div>
                ) : method === "credit" ? (
                  <div className="mt-3 space-y-2 rounded-xl border border-warn/30 bg-warn/10 p-2.5">
                    <select className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)}
                            aria-label={key("customer")} data-testid="pos-customer">
                      <option value="">{key("customer")}</option>
                      {(catalog.customers ?? []).map((c) => (
                        <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ""}</option>
                      ))}
                    </select>
                    {!customerId ? (
                      <div className="flex gap-2">
                        <input className="input" value={newCustomer.name} placeholder={key("customer_name")}
                               aria-label={key("customer_name")} data-testid="pos-customer-name"
                               onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} />
                        <input className="input" value={newCustomer.phone} inputMode="tel" placeholder={key("customer_phone")}
                               aria-label={key("customer_phone")} data-testid="pos-customer-phone"
                               onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-3">
                    <label className="mb-1 block text-[11px] font-medium text-muted" htmlFor="pos-ref">{key("approval_ref_optional")}</label>
                    <input id="pos-ref" className="input h-12 tabular-nums" value={ref} onChange={(e) => setRef(e.target.value)}
                           placeholder={key("approval_ref_hint")} aria-label={key("approval_ref_optional")} data-testid="pos-ref" dir="ltr" />
                    <p className="mt-1 text-[11px] text-muted">{key("approval_ref_note")}</p>
                  </div>
                )}
              </div>

              <div className="shrink-0 border-t border-line p-3">
              {/* The change is money the cashier reads across the counter, so it lives with the
                  confirm button and never under the fold: the field above stays whole, the bar
                  never covers it, and the body has nothing left to scroll at either width. */}
              <div className="mb-2 flex items-baseline justify-between rounded-xl bg-surface-2 px-3 py-1">
                <span className="text-[11px] text-muted">{key("change_due")}</span>
                <span key={totals.change} className="amount-pop text-lg font-bold tabular-nums" data-testid="pos-change" dir="ltr">{egp(totals.change, locale)}</span>
              </div>
              <button className="btn-primary h-12 w-full justify-between text-base" onClick={completeSale}
                      disabled={!cart.length || busy || !payValid} data-testid="pos-complete">
                <span>{key("confirm_payment")}</span>
                <span className="tabular-nums">{egp(totals.total, locale)}</span>
              </button>
              </div>
            </div>
          </div>
        ), document.body) : null}

      </aside>

      {/* On a laptop the cart is one row across the foot of the working area, flush with the
          screen's bottom edge: the count, what is owed, and the way in. The row stops at the side
          menu instead of running under it, and the shelf keeps its height as bottom padding so no
          card and no «عرض المزيد» ever sits under it. */}
      {mounted ? createPortal(
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          aria-label={key("cart")}
          aria-expanded={cartOpen}
          data-testid="pos-cart-bar"
          style={{ insetInlineStart: railW, width: `calc(100vw - ${railW}px)` }}
          className={`pos-cart-bar ${payOpen ? "is-hidden" : ""}`}
        >
          <span className="pos-cart-bar-lead">
            <span className="pos-cart-bar-glyph">
              <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 4h2.2l2.1 10.4a2 2 0 0 0 2 1.6h7.4a2 2 0 0 0 2-1.5L20.5 8H6" />
                <circle cx="9.5" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" />
              </svg>
              <span className="pos-cart-bar-count" data-testid="pos-bar-count">{cart.reduce((n, l) => n + l.qty, 0)}</span>
            </span>
            <span className="pos-cart-bar-label">{key("cart")}</span>
          </span>
          <span className="pos-cart-bar-total" data-label={key("total")} dir="ltr" data-testid="pos-bar-total">{egp(totals.total, locale)}</span>
          <span className="pos-cart-bar-go">
            {key("cart_open_hint")}
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
          </span>
        </button>,
        document.body,
      ) : null}

      {/* On a phone the cart is the dock's own slot - the tile the WhatsApp line used to hold -
          so nothing floats over the shelf and the count sits where the thumb already is. */}
      {mounted ? createPortal(
        <button
          type="button"
          onClick={() => (cartOpen ? closeCart() : setCartOpen(true))}
          aria-expanded={cartOpen}
          aria-label={key("cart")}
          data-testid="pos-float-cart"
          className={`dock-item dock-cart-tile ${cartOpen ? "dock-active" : ""} ${cart.reduce((n, l) => n + l.qty, 0) > 0 ? "is-hot" : ""}`}
        >
          <span className="dock-cart-glyph">
            <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 4h2.2l2.1 10.4a2 2 0 0 0 2 1.6h7.4a2 2 0 0 0 2-1.5L20.5 8H6" />
              <circle cx="9.5" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" />
            </svg>
            {cart.reduce((n, l) => n + l.qty, 0) > 0 ? (
              <span className="dock-cart-count" data-testid="pos-float-count">{cart.reduce((n, l) => n + l.qty, 0)}</span>
            ) : null}
          </span>
          <span>{key("cart")}</span>
        </button>,
        document.getElementById("dock-cart-slot") ?? document.body,
      ) : null}

      {toast ? (
        <div className="toast fixed bottom-[calc(env(safe-area-inset-bottom,0px)+4.75rem)] start-1/2 z-40 -translate-x-1/2 rounded-xl bg-ink px-4 py-2.5 text-sm text-accent-ink shadow-lg sm:bottom-4" role="status">{toast}</div>
      ) : null}

      {lastSale ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/45 p-3 sm:p-4">
          {/* The backdrop is the only thing that owns the screen; the window is sized by the box it
              is given, so a phone margin can never push its edges off the screen. */}
          <div className="cart-window is-inline min-h-0" data-testid="receipt-card">
            <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-3" data-print="hide">
              <h3 className="h2 flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-success/15 text-success" aria-hidden>✓</span>{key("sale_saved")}</h3>
              <button className="text-sm text-muted" onClick={() => { setLastSale(null); setSaleOnDevice(false); }} aria-label="close" data-testid="receipt-close">✕</button>
            </div>
            {saleOnDevice ? (
              <p className="flex items-start gap-2 border-b border-line bg-warn/10 px-4 py-2 text-[11.5px] leading-relaxed text-ink" data-print="hide" data-testid="receipt-queued">
                <span aria-hidden className="mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full bg-warn" />
                {key("receipt_queued_note")}
              </p>
            ) : null}
            {/* The receipt scrolls; the two actions a cashier needs next never leave the bottom. */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
              <div className="receipt-paper rounded-xl border border-dashed border-black/15 p-3">
                <ReceiptBody sale={lastSale} header={catalog.receipt.header_ar || shopLabel} footer={catalog.receipt.footer_ar}
                             branchName={catalog.branch_name_ar} cashier={cashierName}
                             contact={receiptContact(catalog.receipt, { address: catalog.branch_address, phone: catalog.branch_phone })}
                             methodLabel={key(lastSale.payments[0]?.method === "cash" ? "pay_cash" : lastSale.payments[0]?.method === "card" ? "pay_card" : lastSale.payments[0]?.method === "wallet" ? "pay_wallet" : "pay_instapay")}
                             tenderedText={egp(lastSale.paid_total, locale)} changeText={egp(lastSale.change_due, locale)} />
              </div>
            </div>
            {/* Three actions, three equal columns that are allowed to shrink: a label never pushes a
                button past the window's edge on a phone. */}
            <div className="grid shrink-0 grid-cols-3 gap-2 border-t border-line px-3 py-3" data-print="hide">
              <button className="btn-ghost min-w-0 justify-center px-2 text-[12.5px] sm:text-sm" onClick={printLast} data-testid="receipt-print"><Icon name="print" /><span className="sm:hidden">{key("print_short")}</span><span className="hidden sm:inline">{key("print_receipt")}</span></button>
              <button className="btn-ghost min-w-0 justify-center px-2 text-[12.5px] sm:text-sm" onClick={returnLastSale} data-testid="return-last"><span className="truncate">{key("returns_title")}</span></button>
              <button className="btn-primary min-w-0 justify-center px-2 text-[12.5px] sm:text-sm" onClick={() => setLastSale(null)} data-testid="receipt-new"><span className="truncate">{key("new_sale")}</span></button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
    </>
  );
}

/** A drop-down on the cashier rail. On a phone the list spans the rail, so it never leaves the screen. */
function RailMenu({ testid, label, text, shortText, value, options, open, onOpen, onPick, grow = false }: {
  testid: string; label: string; text: string; shortText?: string; value: string; open: boolean; grow?: boolean;
  options: { id: string; label: string; count?: number; testid?: string }[];
  onOpen: (v: boolean) => void; onPick: (id: string) => void;
}) {
  return (
    <div className={`min-w-0 sm:relative ${grow ? "flex-1 sm:flex-none" : "shrink-0"}`}>
      <button type="button" onClick={() => onOpen(!open)} data-testid={testid} aria-expanded={open} aria-label={`${label}: ${text}`}
              className="btn btn-sm pos-rail-btn min-h-11 min-w-11 w-full justify-between gap-1.5 border border-line bg-surface text-ink hover:bg-surface-2 sm:w-auto">
        <span className="min-w-0 flex-1 truncate">
          {shortText ? (<><span className="sm:hidden">{shortText}</span><span className="hidden sm:inline">{text}</span></>) : text}
        </span>
        <span className="pos-rail-ico shrink-0"><svg viewBox="0 0 24 24" className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg></span>
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-30" onClick={() => onOpen(false)} aria-hidden />
          <div className="pop-in absolute inset-x-0 top-full z-40 mt-1 max-h-[60vh] overflow-y-auto rounded-2xl border border-line bg-surface py-1 shadow-pop sm:inset-x-auto sm:end-0 sm:w-64" role="menu" data-testid={`${testid}-menu`}>
            {options.map((o) => (
              <button key={o.id || "none"} type="button" role="menuitemradio" aria-checked={value === o.id} data-testid={o.testid}
                      onClick={() => { onPick(o.id); onOpen(false); }}
                      className={`flex min-h-[40px] w-full items-center gap-2 px-3 text-start text-[13px] hover:bg-surface-2 ${value === o.id ? "font-semibold text-accent" : "text-ink"}`}>
                <span className="min-w-0 flex-1">{o.label}</span>
                {o.count !== undefined ? <span className="text-xs tabular-nums text-muted">{o.count}</span> : null}
                <span aria-hidden className="w-3">{value === o.id ? "✓" : ""}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}


/** The drawer's own window: the person confirms the record the system holds — their name, their
    role, their branch and the time the shift will be stamped with — not a copy they typed. */
function ShiftSheet({ locale, name, branch, shift, openingCash, setOpeningCash, counted, setCounted, busy, onOpen, onCloseShift, onClose }: {
  locale: Locale;
  name: string; branch: string;
  shift: { id: string; opened_at?: string; opening_cash?: number; local?: boolean } | null;
  counted: string; setCounted: (v: string) => void; onCloseShift: () => void;
  openingCash: string; setOpeningCash: (v: string) => void; busy: boolean;
  onOpen: () => void | Promise<void>; onClose: () => void;
}) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const opened = shift?.opened_at ? fmtClock12(shift.opened_at) : null;
  return (
    <>
      <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label={t(locale, "open_shift")} data-testid="shift-sheet"
           className="pop-in fixed inset-x-3 bottom-3 z-[61] mx-auto max-w-md rounded-3xl border border-line bg-surface p-4 shadow-pop sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:w-[24rem] sm:-translate-y-1/2">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="h2">{shift ? t(locale, "shift_is_open") : t(locale, "open_shift")}</h2>
            <p className="text-xs text-muted">{shift ? t(locale, "shift_running_hint") : t(locale, "shift_sheet_hint")}</p>
          </div>
          <button type="button" onClick={onClose} data-testid="shift-sheet-close" aria-label={t(locale, "close")}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        {/* The record, as the system holds it. */}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-2xl bg-surface-2 p-3 text-sm">
          <dt className="text-muted">{t(locale, "actor")}</dt><dd className="font-semibold">{name}</dd>
          <dt className="text-muted">{t(locale, "branch")}</dt><dd>{branch}</dd>
          <dt className="text-muted">{shift ? t(locale, "opened_at") : t(locale, "opening_time")}</dt>
          <dd className="tabular-nums" dir="ltr">{shift ? opened : now ? fmtClock12(now.toISOString()) : "—"}</dd>
          {shift?.local ? <><dt className="text-muted">—</dt><dd className="text-[11px] text-muted">{t(locale, "sale_saved_offline")}</dd></> : null}
        </dl>

        {shift ? (
          <div className="mt-3">
            <label className="block text-xs font-medium text-muted" htmlFor="shift-counted">{t(locale, "counted_cash")}</label>
            <input id="shift-counted" className="input mt-1 w-full tabular-nums" inputMode="decimal" dir="ltr"
                   placeholder="0.00" value={counted}
                   onChange={(e) => setCounted(e.target.value)} data-testid="shift-sheet-counted" />
            <button type="button" onClick={onCloseShift} disabled={busy} data-testid="shift-sheet-confirm-close"
                    className="btn-primary mt-3 w-full">{t(locale, "confirm_close")}</button>
            <p className="mt-2 text-[11px] text-muted">{t(locale, "shift_close_hint")}</p>
          </div>
        ) : (
          <div className="mt-3">
            <label className="block text-xs font-medium text-muted" htmlFor="shift-float">{t(locale, "opening_cash")}</label>
            <input id="shift-float" className="input mt-1 w-full tabular-nums" inputMode="decimal" dir="ltr"
                   placeholder="0.00" value={openingCash}
                   onChange={(e) => setOpeningCash(e.target.value)} data-testid="shift-sheet-float" />
            <button type="button" onClick={onOpen} disabled={busy} data-testid="shift-sheet-open"
                    className="btn-primary mt-3 w-full">{t(locale, "confirm_open")}</button>
          </div>
        )}
        <a href={`/${locale}/shifts`} data-testid="shift-sheet-close-link"
           className="mt-2 block text-center text-[11px] text-muted underline underline-offset-2 hover:text-accent">
          {t(locale, "nav_shifts")}
        </a>
      </div>
    </>
  );
}
