"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { egp, round2 } from "@/lib/money";
import { t, type Dict } from "@/lib/i18n";
import type { Catalog, CatalogProduct, CartLine, Locale, PendingSale } from "@/lib/types";
import { getMeta, loadCatalog, listOutbox, pendingCount, queueOperation, queueSale, saveCatalog, setMeta } from "@/lib/offline";
import { deviceId } from "@/lib/device";
import { flushOutbox, refreshCatalog } from "@/lib/sync-client";
import { ReceiptBody, receiptHtml } from "./Receipt";
import { receiptJobBase64, saleLines, sendViaUsb } from "@/lib/receipt-raster";
import { fromBase64 } from "@/lib/escpos";
import { Icon } from "./Icon";

export function PosTerminal({ locale, cashierName, branchId }: { locale: Locale; cashierName: string; branchId: string }) {
  const key = (k: keyof Dict) => t(locale, k);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [stock, setStock] = useState<Record<string, number>>({});
  const [shift, setShift] = useState<{ id: string; opened_at?: string; opening_cash?: number; local?: boolean } | null>(null);
  const [openingCash, setOpeningCash] = useState("0");
  const [countedCash, setCountedCash] = useState("");
  const [method, setMethod] = useState<"cash" | "card" | "wallet">("cash");
  const [paid, setPaid] = useState("");
  const [discount, setDiscount] = useState("");
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [lastSale, setLastSale] = useState<PendingSale | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [touchMode, setTouchMode] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(48);
  const searchRef = useRef<HTMLInputElement>(null);

  const applyCatalog = useCallback((data: Catalog) => {
    setCatalog(data);
    setStock(Object.fromEntries(data.products.map((p) => [p.id, p.stock])));
    const s = (data as any).shift;
    setShift(s ? { id: s.id } : null);
    if (!s) {
      getMeta<{ id: string; opened_at: string; opening_cash: number }>("shift").then((local) => {
        if (local) setShift({ ...local, local: true });
      });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const fresh = await refreshCatalog(branchId);
      if (!alive) return;
      if (fresh) { applyCatalog(fresh); setFromCache(false); }
      else {
        const cached = await loadCatalog(branchId);
        if (cached && alive) { applyCatalog(cached); setFromCache(true); }
      }
      setOnline(navigator.onLine);
      setPending(await pendingCount());
    })();
    const onOnline = async () => {
      setOnline(true);
      const fresh = await refreshCatalog(branchId);
      if (fresh) { applyCatalog(fresh); setFromCache(false); }
      await flushOutbox();
      setPending(await pendingCount());
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => { alive = false; window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
  }, [applyCatalog, branchId]);

  useEffect(() => {
    if (toast) { const id = window.setTimeout(() => setToast(null), 2600); return () => window.clearTimeout(id); }
  }, [toast]);

  useEffect(() => { setVisibleLimit(48); }, [query, branchId]);

  const matchingProducts = useMemo(() => {
    const list = catalog?.products ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => [p.name_ar, p.name_en, p.sku, p.barcode ?? ""].some((v) => v.toLowerCase().includes(q)));
  }, [catalog, query]);
  const filtered = useMemo(() => matchingProducts.slice(0, visibleLimit), [matchingProducts, visibleLimit]);

  const intelligence = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const lowStock = (catalog?.products ?? []).filter((p) => p.stock > 0 && p.stock <= p.min_stock).length;
    const nearExpiry = (catalog?.products ?? []).filter((p) => p.batches.some((b) =>
      b.qty_on_hand > 0 && !b.expired && b.expiry_date >= today &&
      (new Date(b.expiry_date).getTime() - Date.now()) / 86400000 <= catalog!.expiry_warn_days
    )).length;
    const expired = (catalog?.products ?? []).filter((p) => p.expired_qty > 0).length;
    return { lowStock, nearExpiry, expired };
  }, [catalog]);

  const totals = useMemo(() => {
    const subtotal = round2(cart.reduce((s, l) => s + l.qty * l.unit_price, 0));
    const tax = round2(cart.reduce((s, l) => s + (l.qty * l.unit_price * l.tax_rate) / 100, 0));
    const disc = Math.min(round2(Number(discount) || 0), subtotal);
    const total = round2(subtotal + tax - disc);
    const paidNum = method === "cash" ? round2(Number(paid) || total) : total;
    return { subtotal, tax, disc, total, paidNum, change: round2(Math.max(0, paidNum - total)) };
  }, [cart, discount, paid, method]);

  function eligibleBatches(product: CatalogProduct) {
    const today = new Date().toISOString().slice(0, 10);
    return [...product.batches]
      .filter((batch) => batch.qty_on_hand > 0 && !batch.expired && batch.expiry_date >= today)
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
  }

  function buildProductLines(product: CatalogProduct, quantity: number): CartLine[] | null {
    let remaining = quantity;
    const lines: CartLine[] = [];
    for (const batch of eligibleBatches(product)) {
      if (remaining <= 0) break;
      const allocated = Math.min(remaining, batch.qty_on_hand);
      if (allocated <= 0) continue;
      lines.push({
        key: `${product.id}-${batch.id}`, product_id: product.id, batch_id: batch.id,
        name_ar: product.name_ar, name_en: product.name_en,
        qty: allocated, unit_price: product.price, tax_rate: product.tax_rate,
      });
      remaining -= allocated;
    }
    return remaining > 0 ? null : lines;
  }

  function replaceProductLines(product: CatalogProduct, quantity: number) {
    const lines = buildProductLines(product, quantity);
    if (!lines) {
      setToast(`${key("out_of_stock")} — ${locale === "ar" ? product.name_ar : product.name_en}`);
      return false;
    }
    setCart((prev) => [...prev.filter((line) => line.product_id !== product.id), ...lines]);
    return true;
  }

  function addToCart(product: CatalogProduct) {
    const current = cart.filter((line) => line.product_id === product.id).reduce((sum, line) => sum + line.qty, 0);
    if (replaceProductLines(product, current + 1)) {
      setQuery("");
      searchRef.current?.focus();
    }
  }

  function changeQty(lineKey: string, delta: number) {
    const line = cart.find((item) => item.key === lineKey);
    if (!line) return;
    const product = catalog?.products.find((item) => item.id === line.product_id);
    if (!product) return;
    const current = cart.filter((item) => item.product_id === product.id).reduce((sum, item) => sum + item.qty, 0);
    replaceProductLines(product, Math.max(0, current + delta));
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
        const opened = { id: data.shift_id, opening_cash: cash, opened_at: new Date().toISOString(), branch_id: branchId };
        await setMeta("shift", opened);
        setShift(opened);
        setToast(key("shift_open"));
      } else setToast(key("error_generic"));
    } catch {
      // Offline: the shift opens on the device and travels with the first sale.
      const local = { id: crypto.randomUUID(), opened_at: new Date().toISOString(), opening_cash: cash, branch_id: branchId };
      await setMeta("shift", local);
      await queueOperation({ branch_id: branchId, type: "shift.open", occurred_at: local.opened_at, payload: { shift_id: local.id, opening_cash: cash, opened_at: local.opened_at } });
      setShift({ ...local, local: true });
      setToast(key("shift_open"));
    } finally { setBusy(false); }
  }

  async function closeShift() {
    if (!shift) return;
    const counted = Number(countedCash);
    if (!Number.isFinite(counted) || counted < 0) { setToast(key("error_generic")); return; }
    setBusy(true);
    const closedAt = new Date().toISOString();
    try {
      if (!navigator.onLine || shift.local) {
        await queueOperation({ branch_id: branchId, type: "shift.close", occurred_at: closedAt,
          payload: { shift_id: shift.id, counted_cash: round2(counted), notes: "Closed from POS terminal" } });
        if (navigator.onLine) await flushOutbox();
        await setMeta("shift", null);
        setShift(null);
        setCountedCash("");
        setPending(await pendingCount());
        setToast(key("shift_closed"));
        return;
      }
      const res = await fetch("/api/shifts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close", counted_cash: counted }),
      });
      if (!res.ok) throw new Error("shift_close_failed");
      await setMeta("shift", null);
      setShift(null);
      setCountedCash("");
      setToast(key("shift_closed"));
    } catch {
      if (!navigator.onLine) {
        await queueOperation({ branch_id: branchId, type: "shift.close", occurred_at: closedAt,
          payload: { shift_id: shift.id, counted_cash: round2(counted), notes: "Closed from POS terminal" } });
        await setMeta("shift", null);
        setShift(null);
        setCountedCash("");
        setToast(key("shift_closed"));
      } else setToast(key("error_generic"));
    } finally { setBusy(false); }
  }

  async function completeSale() {
    if (!cart.length || !catalog) return;
    if (!shift) { setToast(key("no_shift_warning")); return; }
    setBusy(true);
    const offlineNow = !navigator.onLine;
    const sale: PendingSale = {
      client_id: crypto.randomUUID(),
      branch_id: branchId,
      shift_id: shift.id,
      device_id: deviceId(),
      shift_opening_cash: shift.opening_cash ?? 0,
      shift_opened_at: shift.opened_at ?? new Date().toISOString(),
      created_at: new Date().toISOString(),
      created_offline: offlineNow,
      lines: cart.map((l) => ({
        product_id: l.product_id, batch_id: l.batch_id,
        name_snapshot: locale === "ar" ? l.name_ar : l.name_en,
        qty: l.qty, unit_price: l.unit_price, tax_rate: l.tax_rate,
        line_total: round2(l.qty * l.unit_price),
        tax_amount: round2((l.qty * l.unit_price * l.tax_rate) / 100),
      })),
      payments: [{ method, amount: totals.paidNum }],
      subtotal: totals.subtotal, discount: totals.disc, tax_total: totals.tax,
      total: totals.total, paid_total: totals.paidNum, change_due: totals.change,
      status: "pending", attempts: 0,
    };
    await queueSale(sale);
    setPending(await pendingCount());
    let saleSynced = false;
    if (navigator.onLine) {
      const result = await flushOutbox();
      setPending(result.pending);
      const queued = (await listOutbox()).find((item) => item.client_id === sale.client_id);
      if (queued?.status === "conflict" || result.failed > 0 && queued?.status !== "synced") {
        const fresh = await refreshCatalog(branchId);
        if (fresh) applyCatalog(fresh);
        setCart(sale.lines.map((item) => {
          const product = catalog.products.find((candidate) => candidate.id === item.product_id);
          return {
            key: `${item.product_id}-${item.batch_id ?? "none"}`,
            product_id: item.product_id, batch_id: item.batch_id,
            name_ar: product?.name_ar ?? item.name_snapshot,
            name_en: product?.name_en ?? item.name_snapshot,
            qty: item.qty, unit_price: item.unit_price, tax_rate: item.tax_rate,
          };
        }));
        setDiscount(String(sale.discount));
        setPaid(sale.paid_total > 0 ? String(sale.paid_total) : "");
        setLastSale(null);
        setToast(key("error_generic"));
        setBusy(false);
        return;
      }
      saleSynced = queued?.status === "synced";
    }

    if (!saleSynced) {
      const soldByProduct = new Map<string, number>();
      const soldByBatch = new Map<string, number>();
      for (const line of sale.lines) {
        soldByProduct.set(line.product_id, (soldByProduct.get(line.product_id) ?? 0) + line.qty);
        if (line.batch_id) soldByBatch.set(line.batch_id, (soldByBatch.get(line.batch_id) ?? 0) + line.qty);
      }
      const updated: Catalog = {
        ...catalog,
        products: catalog.products.map((product) => ({
          ...product,
          stock: Math.max(0, product.stock - (soldByProduct.get(product.id) ?? 0)),
          batches: product.batches.map((batch) => ({
            ...batch,
            qty_on_hand: Math.max(0, batch.qty_on_hand - (soldByBatch.get(batch.id) ?? 0)),
          })),
        })),
      };
      setCatalog(updated);
      setStock(Object.fromEntries(updated.products.map((product) => [product.id, product.stock])));
      await saveCatalog(branchId, updated);
    } else {
      const fresh = await refreshCatalog(branchId);
      if (fresh) applyCatalog(fresh);
    }
    setLastSale(sale);
    setCart([]);
    setDiscount("");
    setPaid("");
    setToast(saleSynced ? key("sale_saved") : key("sale_saved_offline"));
    setPending(await pendingCount());
    setBusy(false);
  }

  async function printLast() {
    if (!lastSale || !catalog) return;
    try {
      const lines = saleLines(lastSale, locale === "ar" ? catalog.receipt.header_ar : catalog.receipt.header_en, locale === "ar" ? catalog.receipt.footer_ar : catalog.receipt.footer_en, locale === "ar" ? catalog.branch_name_ar : catalog.branch_name_en, cashierName);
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
    const html = receiptHtml(lastSale, locale === "ar" ? catalog.receipt.header_ar : catalog.receipt.header_en, locale === "ar" ? catalog.receipt.footer_ar : catalog.receipt.footer_en, locale === "ar" ? catalog.branch_name_ar : catalog.branch_name_en, cashierName);
    const w = window.open("", "_blank", "width=380,height=640");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  }

  if (!catalog) return <div className="card card-pad muted">{key("loading")}…</div>;

  return (
    <div className={`pos-workspace${touchMode ? " pos-touch-mode" : ""}`}>
      <div className="pos-commandbar">
        <div className="min-w-0">
          <div className="pos-eyebrow">{locale === "ar" ? "نقطة البيع · PHARMA POS" : "POINT OF SALE · PHARMA POS"}</div>
          <h2 className="pos-title">{locale === "ar" ? "مساحة البيع الذكية" : "Smart checkout workspace"}</h2>
          <p className="pos-subtitle">{locale === "ar" ? "بحث فوري، مراجعة دقيقة، وإتمام أسرع لكل فاتورة." : "Instant product lookup, precise review, and a faster checkout for every sale."}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={`pos-mode-toggle${touchMode ? " is-active" : ""}`} onClick={() => setTouchMode((value) => !value)} aria-pressed={touchMode}>
            <span aria-hidden="true">▦</span>{touchMode ? (locale === "ar" ? "وضع اللمس مفعّل" : "Touch mode on") : (locale === "ar" ? "وضع اللمس" : "Touch mode")}
          </button>
          <div className="pos-live-status">
            <span className={online ? "pos-status-dot is-online" : "pos-status-dot is-offline"} />
            <span>{online ? key("online_badge") : key("offline_badge")}</span>
            <span className="pos-status-divider" />
            <span>{pending > 0 ? `${pending} · ${key("pending_badge")}` : key("synced_all")}</span>
          </div>
        </div>
      </div>
      <div className="pos-layout grid gap-4 xl:grid-cols-[minmax(0,1fr)_410px]">
      <section>
        <div className="card card-pad">
          <div className="pos-catalog-heading">
            <div><div className="pos-section-kicker">{locale === "ar" ? "دليل المنتجات" : "PRODUCT DIRECTORY"}</div><h2 className="h2">{locale === "ar" ? "الأدوية والمنتجات" : "Medicines & products"}</h2><p className="form-hint">{locale === "ar" ? "امسح الباركود أو اكتب اسم الصنف أو كوده لإضافته فوراً." : "Scan a barcode or type a product name or SKU to add it instantly."}</p></div>
            <span className="pos-result-count">{matchingProducts.length} <span>/ {catalog.products.length}</span></span>
          </div>
          <div className="pos-search-row">
            <div className="pos-search-box relative min-w-[240px] flex-1">
              <input
                ref={searchRef}
                data-testid="pos-search"
                className="input pos-search-input ps-11"
                placeholder={key("search_placeholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && filtered[0]) addToCart(filtered[0]); }}
                autoFocus
              />
              <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-ink/35">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              </span>
              {query ? <button type="button" className="pos-search-clear" onClick={() => { setQuery(""); searchRef.current?.focus(); }} aria-label={locale === "ar" ? "مسح البحث" : "Clear search"}>×</button> : <kbd className="pos-search-hint">↵</kbd>}
            </div>
            {fromCache ? <span className="badge-muted">{key("install_note")}</span> : null}
          </div>
          {(intelligence.lowStock + intelligence.nearExpiry + intelligence.expired) > 0 ? (
            <section className="pos-intelligence" aria-label={locale === "ar" ? "تنبيهات المخزون والصلاحية" : "Stock and expiry insights"}>
              <div className="pos-intelligence-heading"><span className="pos-intelligence-pulse" />{locale === "ar" ? "مساعد المخزون الذكي" : "INTELLIGENT STOCK ASSIST"}</div>
              <div className="pos-intelligence-items">
                {intelligence.lowStock > 0 ? <span className="pos-insight is-warning"><b>{intelligence.lowStock}</b>{locale === "ar" ? " أصناف منخفضة المخزون" : " low-stock items"}</span> : null}
                {intelligence.nearExpiry > 0 ? <span className="pos-insight is-caution"><b>{intelligence.nearExpiry}</b>{locale === "ar" ? " أصناف قريبة الصلاحية" : " near-expiry items"}</span> : null}
                {intelligence.expired > 0 ? <span className="pos-insight is-danger"><b>{intelligence.expired}</b>{locale === "ar" ? " أصناف بها كميات منتهية" : " items with expired quantity"}</span> : null}
              </div>
            </section>
          ) : null}

          <div className="pos-product-grid mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {filtered.map((p) => {
              const left = stock[p.id] ?? 0;
              const today = new Date().toISOString().slice(0, 10);
              const near = p.batches.some((b) => {
                const days = (new Date(b.expiry_date).getTime() - Date.now()) / 86400000;
                return b.qty_on_hand > 0 && !b.expired && b.expiry_date >= today && days >= 0 && days <= catalog.expiry_warn_days;
              });
              return (
                <button
                  key={p.id}
                  data-testid={`pos-product-${p.sku}`}
                  onClick={() => addToCart(p)}
                  className="pos-product-card group flex h-full flex-col justify-between rounded-xl border border-black/5 p-3.5 text-start transition hover:border-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
                  style={{ minHeight: 92 }}
                >
                  <span className="pos-product-name line-clamp-2 text-sm font-semibold leading-snug">{locale === "ar" ? p.name_ar : p.name_en}</span>
                  <span className="pos-product-code">{p.sku}{p.barcode ? ` · ${p.barcode}` : ""}</span>
                  <span className="pos-product-signals">
                    {p.stock > 0 && p.stock <= p.min_stock ? <span className="pos-mini-signal is-warning">{locale === "ar" ? "مخزون منخفض" : "Low stock"}</span> : null}
                    {p.expired_qty > 0 ? <span className="pos-mini-signal is-danger">{locale === "ar" ? "منتهي" : "Expired"} · {p.expired_qty}</span> : null}
                    {near ? <span className="pos-mini-signal is-caution">{locale === "ar" ? "قريب الصلاحية" : "Near expiry"}</span> : null}
                  </span>
                  <span className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                    <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{egp(p.price, locale)}</span>
                    <span className={`whitespace-nowrap text-[11px] tabular-nums ${left <= 0 ? "text-red-600" : near ? "text-amber-600" : "text-ink/40"}`}>
                      {left <= 0
                        ? (p.expired_qty > 0 ? `${p.expired_qty} ${key("expired_badge")}` : key("out_of_stock"))
                        : `${left} ${key("stock_left")}`}
                    </span>
                  </span>
                </button>
              );
            })}
            {!filtered.length ? <div className="col-span-full rounded-2xl border border-dashed border-black/10 px-4 py-10 text-center"><div className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-xl bg-black/[.04] text-lg">⌕</div><p className="muted">{key("no_data")}</p></div> : null}
            {matchingProducts.length > filtered.length ? (
              <div className="col-span-full flex justify-center pt-3">
                <button type="button" className="btn-ghost btn-sm" onClick={() => setVisibleLimit((current) => Math.min(current + 48, matchingProducts.length))}>
                  {locale === "ar" ? `عرض المزيد · ${Math.min(48, matchingProducts.length - filtered.length)} صنف` : `Load more · ${Math.min(48, matchingProducts.length - filtered.length)} items`}
                </button>
              </div>
            ) : null}
            
          </div>
        </div>
      </section>

      <aside className="pos-checkout space-y-3 xl:sticky xl:top-24 xl:self-start">
        {!shift ? (
          <div className="card card-pad border-amber-300/60 bg-amber-50/60">
            <div className="text-sm font-semibold">{key("no_shift_warning")}</div>
            <div className="mt-2 flex gap-2">
              <input className="input" inputMode="decimal" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} aria-label={key("opening_cash")} />
              <button className="btn-primary" onClick={openShift} disabled={busy}>{key("open_shift")}</button>
            </div>
          </div>
        ) : (
          <div className="card card-pad space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="badge-ok">{key("shift_open")}</span>
              <span className="tabular-nums text-ink/50">{shift.id.slice(0, 8)}</span>
            </div>
            <label className="label" htmlFor="shift-counted-cash">{key("counted_cash")}</label>
            <input id="shift-counted-cash" className="input" inputMode="decimal" value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)} placeholder="0.00" />
            <button className="btn-ghost w-full border border-black/10" onClick={closeShift} disabled={busy || countedCash.trim() === ""}>
              {key("close_shift")}
            </button>
          </div>
        )}

        <div className="card card-pad pos-cart-card">
          <div className="mb-2 flex items-center justify-between">
            <div><div className="pos-section-kicker">{locale === "ar" ? "الفاتورة الحالية" : "CURRENT TICKET"}</div><h2 className="h2">{key("cart")} <span className="pos-cart-count">{cart.reduce((sum, line) => sum + line.qty, 0)}</span></h2></div>
            {cart.length ? <button className="text-xs text-ink/50 hover:text-red-600" onClick={() => setCart([])}>{key("clear_cart")}</button> : null}
          </div>

          {!cart.length ? (
            <p className="muted py-6 text-center">{key("cart_empty")}</p>
          ) : (
            <ul className="divide-y divide-black/5">
              {cart.map((l) => (
                <li key={l.key} className="flex items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-sm leading-snug">{locale === "ar" ? l.name_ar : l.name_en}</div>
                    <div className="text-xs tabular-nums text-ink/45">{egp(l.unit_price, locale)} {l.tax_rate ? `· ${l.tax_rate}%` : ""}</div>
                    {(() => {
                      const product = catalog.products.find((item) => item.id === l.product_id);
                      const batch = product?.batches.find((item) => item.id === l.batch_id);
                      return batch ? <div className="pos-line-batch">{locale === "ar" ? "تشغيلة" : "Batch"}: <b>{batch.batch_no}</b><span>·</span>{locale === "ar" ? "الصلاحية" : "Exp"}: <b>{batch.expiry_date}</b><span className="pos-fefo-tag">FEFO</span></div>
                        : <div className="pos-line-batch is-unassigned">{locale === "ar" ? "لا توجد تشغيلة متاحة مرتبطة بهذا الصنف" : "No eligible batch linked to this item"}</div>;
                    })()}
                  </div>
                  <div className="flex items-center gap-1">
                    <button className="btn-ghost btn-sm px-2" onClick={() => changeQty(l.key, -1)} aria-label={locale === "ar" ? "تقليل الكمية" : "Decrease quantity"}>−</button>
                    <span className="w-7 text-center text-sm tabular-nums">{l.qty}</span>
                    <button className="btn-ghost btn-sm px-2" onClick={() => changeQty(l.key, 1)} aria-label={locale === "ar" ? "زيادة الكمية" : "Increase quantity"}>+</button>
                  </div>
                  <div className="w-16 whitespace-nowrap text-end text-sm tabular-nums">{egp(l.qty * l.unit_price, locale)}</div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 space-y-1 border-t border-black/5 pt-3 text-sm">
            <Line label={key("subtotal")} value={egp(totals.subtotal, locale)} />
            <Line label={key("tax")} value={egp(totals.tax, locale)} />
            <div className="flex items-center justify-between">
              <span className="text-ink/60">{key("discount")}</span>
              <input className="input w-24 py-1.5 text-end" inputMode="decimal" value={discount}
                     onChange={(e) => setDiscount(e.target.value)} placeholder="0" aria-label={key("discount")} />
            </div>
            <div className="pos-grand-total mt-1 flex items-center justify-between text-base font-semibold">
              <span>{key("total")}</span>
              <span className="tabular-nums" data-testid="pos-total">{egp(totals.total, locale)}</span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {(["cash", "card", "wallet"] as const).map((m) => (
              <button key={m} onClick={() => setMethod(m)}
                className={`btn btn-sm ${method === m ? "bg-teal-600 text-white" : "border border-black/10 bg-white"}`}>
                {key(m === "cash" ? "pay_cash" : m === "card" ? "pay_card" : "pay_wallet")}
              </button>
            ))}
          </div>

          {method === "cash" ? (
            <div className="mt-2 flex items-center gap-2">
              <input className="input text-end" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)}
                     placeholder={totals.total.toFixed(2)} aria-label={key("paid")} data-testid="pos-paid" />
              <span className="whitespace-nowrap text-xs text-ink/50">{key("change_due")} {egp(totals.change, locale)}</span>
            </div>
          ) : null}

          <button className="btn-primary mt-3 w-full" onClick={completeSale} disabled={!cart.length || busy} data-testid="pos-complete">
            {key("complete_sale")} · {egp(totals.total, locale)}
          </button>
          <p className="mt-2 text-center text-[11px] text-ink/40">{key("fefo_note")}</p>
        </div>

        <div className="pos-sync-footnote"><span>{locale === "ar" ? "حالة المزامنة" : "SYNC STATUS"}</span><span data-testid="pos-pending">{pending > 0 ? `${key("pending_badge")} · ${pending}` : key("synced_all")}</span></div>
      </aside>

      {toast ? (
        <div className="fixed bottom-4 start-1/2 z-40 -translate-x-1/2 rounded-xl bg-ink px-4 py-2.5 text-sm text-white shadow-lg" role="status">{toast}</div>
      ) : null}

      {lastSale ? (
        <div className="dialog-backdrop fixed inset-0 z-50 grid place-items-center p-4">
          <div className="dialog-panel w-full max-w-sm p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="h2">{key("sale_saved")}</h3>
              <button className="text-sm text-ink/40" onClick={() => setLastSale(null)} aria-label="close" data-testid="receipt-close">✕</button>
            </div>
            <div className="rounded-xl border border-dashed border-black/15 bg-[#fcfcfa] p-3">
              <ReceiptBody sale={lastSale} header={locale === "ar" ? catalog.receipt.header_ar : catalog.receipt.header_en} footer={locale === "ar" ? catalog.receipt.footer_ar : catalog.receipt.footer_en}
                           branchName={locale === "ar" ? catalog.branch_name_ar : catalog.branch_name_en} cashier={cashierName} />
            </div>
            <div className="mt-3 flex gap-2">
              <button className="btn-ghost flex-1" onClick={printLast}><Icon name="print" />{key("print_receipt")}</button>
              <button className="btn-primary flex-1" onClick={() => setLastSale(null)}>{key("new_sale")}</button>
            </div>
          </div>
        </div>
      ) : null}
      </div>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink/60">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
