"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import { IphoneMark } from "./IphoneMark";
import { bilingual } from "@/lib/lexicon";

type Person = { id: string; name: string; role: string; branch_name_ar: string; branch_name_en: string };
type Participant = { id: string; name: string; role: string; branch_ar: string; branch_en: string };
type Conversation = {
  id: string; kind: "direct" | "group"; title: string | null;
  last_message: string | null; last_message_type: string | null; last_message_at: string | null;
  last_sender_id: string | null; last_sender_name?: string | null;
  unread_count: number; participants: Participant[];
  /** Per person, not per conversation: one member pins or archives without touching anyone else's list. */
  pinned_at?: string | null; archived_at?: string | null; favourite?: boolean;
  /** The line a search matched, so a hit reads as a message rather than as a chat that contains a word. */
  match?: { id: string; body: string; message_type: string; created_at: string; sender_name: string } | null;
};
type Item = {
  id: string; sku: string; name_ar: string; name_en: string; barcode: string | null;
  price: string | null; stock: number; category: string | null; form?: string | null; unit?: string | null;
};
type Msg = {
  id: string; sender_id: string; sender_name: string; message_type: string; body: string;
  /** Which conversation a message still on this device belongs to. */
  conversation_id?: string;
  created_at: string; product_snapshot: Item | null;
  receipts?: { user_id: string; read_at: string | null }[];
  /** Set only on a message that is still on this device: sending, waiting for a connection, or refused. */
  local?: "sending" | "queued" | "failed";
};
type OutboxItem = { localId: string; conversation_id: string; body: string; message_type: string; product_id?: string; item?: Item; created_at: string };

const OUTBOX_KEY = "pharma-tawasul-outbox-v1";
const LRI = "\u2066", PDI = "\u2069", NBSP = "\u00a0";

/** Money and every number on this screen is written in Latin digits and isolated left-to-right,
 *  so an Arabic sentence never reverses an amount. A price the shop never set is not a zero. */
function money(locale: Locale, value: string | null | undefined) {
  const n = value == null || value === "" ? NaN : Number(value);
  if (!Number.isFinite(n) || n === 0) return t(locale, "chat_no_price");
  return `${LRI}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${NBSP}${locale === "ar" ? "ج.م" : "EGP"}${PDI}`;
}
function qty(locale: Locale, n: number) {
  if (!n || n <= 0) return t(locale, "chat_no_stock");
  return `${LRI}${n.toLocaleString("en-US")}${PDI}`;
}
/** Two letters where a photograph would be: the first letters of the first two words, never a
 *  glyph that pretends to be a picture. */
function initials(name: string) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}
const cairoDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const todayCairo = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });

export function TawasulApp({ locale, meId, meName }: { locale: Locale; meId: string; meName: string }) {
  const ar = locale === "ar";
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "unread" | "groups" | "fav">("all");
  const [archivedCount, setArchivedCount] = useState(0);
  const [showArchived, setShowArchived] = useState(false);
  /** The row a thumb has pulled aside, and by how much. */
  const [swiped, setSwiped] = useState<{ id: string; dx: number } | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [newMode, setNewMode] = useState<"direct" | "group" | null>(null);
  const [sharing, setSharing] = useState(false);
  const [itemQuery, setItemQuery] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [thread, setThread] = useState(false);
  const [online, setOnline] = useState(true);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [urgent, setUrgent] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const lastTs = useRef<string | null>(null);
  const active = conversations.find((c) => c.id === activeId) ?? null;
  const queued = outbox.length;
  const thisThread = messages.filter((m) => !m.conversation_id || m.conversation_id === activeId);

  useEffect(() => { setOnline(typeof navigator === "undefined" ? true : navigator.onLine); }, []);

  // The device keeps its own copy of anything it has not handed over, so a message written in a
  // dead spot is still there after a reload, with an honest state on it.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(OUTBOX_KEY);
      const saved: OutboxItem[] = raw ? JSON.parse(raw) : [];
      if (Array.isArray(saved) && saved.length) {
        setOutbox(saved);
        setMessages((old) => {
          const local = saved
            .filter((o) => !old.some((m) => m.id === o.localId))
            .map<Msg>((o) => ({
              id: o.localId, sender_id: meId, sender_name: meName, message_type: o.message_type,
              body: o.body, created_at: o.created_at, product_snapshot: o.item ?? null, local: "queued", conversation_id: o.conversation_id,
            }));
          return [...local, ...old];
        });
      }
    } catch {}
  }, [meId, meName]);

  useEffect(() => {
    try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox)); } catch {}
  }, [outbox]);

  const loadConversations = useCallback(async (term = "") => {
    try {
      const url = `/api/tawasul/conversations${term ? `?q=${encodeURIComponent(term)}` : ""}`;
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      setConversations(data.conversations ?? []);
      setArchivedCount(data.archived_count ?? 0);
    } catch {}
  }, []);

  // Typing in the search box asks the server after a beat: a search that only looked at the loaded
  // page would miss the line inside a chat, which is the one the shop is usually after.
  useEffect(() => {
    const id = window.setTimeout(() => { void loadConversations(search.trim()); }, 220);
    return () => window.clearTimeout(id);
  }, [search, loadConversations]);

  /** `reset` reads the whole thread (it also marks it read); otherwise only what is newer than
   *  the last row already on screen, which is what keeps a poll small. */
  const loadThread = useCallback(async (conversation: string, reset: boolean) => {
    if (!conversation) return;
    const after = reset ? null : lastTs.current;
    try {
      const url = `/api/tawasul/messages?conversation=${encodeURIComponent(conversation)}${after ? `&after=${encodeURIComponent(after)}` : ""}`;
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      const rows: Msg[] = data.messages ?? [];
      if (reset) {
        setMessages((old) => {
          const kept = old.filter((m) => m.local && !rows.some((x) => x.id === m.id));
          return [...rows, ...kept];
        });
      } else if (rows.length) {
        setMessages((old) => {
          const seen = new Set(old.map((m) => m.id));
          return [...old, ...rows.filter((x) => !seen.has(x.id))];
        });
      }
      const newest = rows.length ? rows[rows.length - 1].created_at : lastTs.current;
      if (newest) lastTs.current = newest;
      if (reset) void loadConversations();
    } catch {}
  }, [loadConversations]);

  // The transport, decided and measured: no socket can be held on this host, so the screen asks
  // the server for what is newer than what it already shows - one small request every 2.5s while
  // the tab is visible and a conversation is open, one list request every 6s, nothing at all while
  // the tab is hidden or the device is offline.
  useEffect(() => {
    void loadConversations();
    const id = window.setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine) void loadConversations(); }, 6000);
    return () => window.clearInterval(id);
  }, [loadConversations]);

  useEffect(() => {
    setUrgent(false);
    if (!activeId) { setMessages([]); lastTs.current = null; return; }
    lastTs.current = null;
    void loadThread(activeId, true);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) void loadThread(activeId, false);
    }, 2500);
    return () => window.clearInterval(id);
  }, [activeId, loadThread]);

  useEffect(() => {
    const onBack = () => {
      if (!activeId) return;
      if (document.visibilityState === "visible") { void loadThread(activeId, true); void loadConversations(); }
    };
    const onOnline = () => { setOnline(true); void flush(); };
    const onOffline = () => setOnline(false);
    window.addEventListener("visibilitychange", onBack);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  });

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length, activeId]);

  useEffect(() => {
    if (!newMode) return;
    const id = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/tawasul/users?q=${encodeURIComponent(search)}`, { cache: "no-store" });
        if (r.ok) setPeople((await r.json()).users ?? []);
      } catch {}
    }, 200);
    return () => window.clearTimeout(id);
  }, [search, newMode]);

  useEffect(() => {
    if (!sharing || itemQuery.trim().length < 2) { setItems([]); return; }
    const id = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/tawasul/products?q=${encodeURIComponent(itemQuery)}`, { cache: "no-store" });
        if (r.ok) setItems((await r.json()).products ?? []);
      } catch {}
    }, 250);
    return () => window.clearTimeout(id);
  }, [itemQuery, sharing]);

  const patch = useCallback((id: string, next: Partial<Msg>) => {
    setMessages((old) => old.map((m) => (m.id === id ? { ...m, ...next } : m)));
  }, []);

  /** Hand one message to the server. A refusal by the server is final and says so; a broken
   *  connection leaves the message on the device, waiting, and it is sent when the line returns. */
  const deliver = useCallback(async (payload: OutboxItem) => {
    try {
      const r = await fetch("/api/tawasul/messages", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conversation_id: payload.conversation_id, body: payload.body,
          message_type: payload.message_type, product_id: payload.product_id,
          client_id: payload.localId.replace(/^local-/, ""),
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (r.status >= 400 && r.status < 500) {
          patch(payload.localId, { local: "failed" });
          setOutbox((o) => o.filter((x) => x.localId !== payload.localId));
          return;
        }
        throw new Error("net");
      }
      const sent: Msg = { ...data.message, receipts: [] };
      setMessages((old) => old.map((m) => (m.id === payload.localId ? sent : m)));
      setOutbox((o) => o.filter((x) => x.localId !== payload.localId));
      lastTs.current = sent.created_at;
      void loadConversations();
    } catch {
      patch(payload.localId, { local: "queued" });
      setOutbox((o) => (o.some((x) => x.localId === payload.localId) ? o : [...o, payload]));
    }
  }, [loadConversations, patch]);

  const flush = useCallback(async () => {
    if (!navigator.onLine) return;
    const waiting = outbox;
    for (const item of waiting) await deliver(item);
  }, [outbox, deliver]);

  useEffect(() => {
    const id = window.setInterval(() => { if (navigator.onLine && outbox.length) void flush(); }, 20000);
    return () => window.clearInterval(id);
  }, [outbox.length, flush]);

  const push = useCallback(async (payload: Omit<OutboxItem, "localId" | "created_at">) => {
    const local: Msg = {
      id: `local-${crypto.randomUUID()}`, sender_id: meId, sender_name: meName,
      message_type: payload.message_type, body: payload.body,
      created_at: new Date().toISOString(), product_snapshot: payload.item ?? null, local: "sending", conversation_id: payload.conversation_id,
    };
    setMessages((old) => [...old, local]);
    await deliver({ ...payload, localId: local.id, created_at: local.created_at });
  }, [deliver, meId, meName]);

  const send = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || !activeId || busy) return;
    setDraft(""); setError(""); setBusy(true);
    try { await push({ conversation_id: activeId, body, message_type: urgent ? "announcement" : "text" }); setUrgent(false); }
    finally { setBusy(false); }
  };

  const retry = async (message: Msg) => {
    const item = outbox.find((o) => o.localId === message.id);
    if (!item) { patch(message.id, { local: "failed" }); return; }
    patch(message.id, { local: "sending" });
    await deliver(item);
  };

  const shareItem = async (item: Item) => {
    if (!activeId || busy) return;
    setBusy(true);
    try {
      await push({
        conversation_id: activeId, body: ar ? item.name_ar : item.name_en,
        message_type: "product", product_id: item.id, item,
      });
      setSharing(false); setItemQuery(""); setItems([]);
    } finally { setBusy(false); }
  };

  /** Pin, favourite or archive one chat for me alone. The row moves at once; the server confirms. */
  const flag = async (id: string, patch: { pinned?: boolean; favourite?: boolean; archived?: boolean }) => {
    setConversations((old) => old.map((c) => c.id === id ? {
      ...c,
      pinned_at: patch.pinned === undefined ? c.pinned_at : patch.pinned ? new Date().toISOString() : null,
      favourite: patch.favourite === undefined ? c.favourite : patch.favourite,
      archived_at: patch.archived === undefined ? c.archived_at : patch.archived ? new Date().toISOString() : null,
    } : c));
    setSwiped(null);
    try {
      await fetch("/api/tawasul/conversations", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      await loadConversations(search.trim());
    } catch {}
  };

  const startConversation = async () => {
    if (!newMode || selected.length < (newMode === "group" ? 2 : 1) || busy) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/tawasul/conversations", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: newMode, title: groupTitle, participant_ids: selected }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error("failed");
      await loadConversations();
      setActiveId(data.id); setThread(true);
      setNewMode(null); setSelected([]); setGroupTitle(""); setSearch("");
    } catch { setError(t(locale, "chat_err_create")); }
    finally { setBusy(false); }
  };

  const title = useCallback((c: Conversation) => {
    if (c.kind === "group") return c.title || t(locale, "chat_group_default");
    const other = c.participants?.find((p) => p.id !== meId);
    return other?.name || t(locale, "chat_private");
  }, [locale, meId]);
  const sub = useCallback((c: Conversation) => {
    if (c.kind === "group") return `${c.participants?.length ?? 0} ${t(locale, "chat_members")}`;
    const other = c.participants?.find((p) => p.id !== meId);
    return other ? (ar ? other.branch_ar : other.branch_en) : t(locale, "chat_subtitle");
  }, [ar, locale, meId]);

  const roleLabel = (role: string) =>
    role === "owner" ? t(locale, "chat_role_owner") : role === "manager" ? t(locale, "chat_role_manager")
      : role === "pharmacist" ? t(locale, "chat_role_pharmacist") : t(locale, "chat_role_cashier");

  const clock = (iso: string) => new Date(iso).toLocaleTimeString(ar ? "ar-EG-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" });
  const dayLabel = (iso: string) => {
    const day = cairoDay(iso);
    if (day === todayCairo()) return t(locale, "chat_today");
    const y = new Date(Date.now() - 86400000).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
    if (day === y) return t(locale, "chat_yesterday");
    return new Date(iso).toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short", timeZone: "Africa/Cairo" });
  };
  const listStamp = (iso: string | null) => {
    if (!iso) return "";
    const day = cairoDay(iso);
    if (day === todayCairo()) return clock(iso);
    const y = new Date(Date.now() - 86400000).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
    if (day === y) return t(locale, "chat_yesterday");
    return new Date(iso).toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short", timeZone: "Africa/Cairo" });
  };

  const visible = useMemo(() => conversations.filter((c) => {
    // An archived chat is out of the list, not gone: the archive row is the only way back to it.
    if (showArchived ? !c.archived_at : Boolean(c.archived_at)) return false;
    if (filter === "unread" && !(c.unread_count > 0)) return false;
    if (filter === "groups" && c.kind !== "group") return false;
    if (filter === "fav" && !c.favourite) return false;
    // The server has already answered a search; this pass only keeps the client's own echo honest.
    return true;
  }), [conversations, filter, showArchived]);
  const unreadTotal = conversations.reduce((n, c) => n + (c.unread_count > 0 ? 1 : 0), 0);

  return (
    <div className="tw-app" dir={ar ? "rtl" : "ltr"} data-testid="tawasul-app">
      <header className="tw-head">
        <IphoneMark size={46} label={t(locale, "chat_title")} />
        <div className="tw-head-text">
          <h1>{t(locale, "chat_title")}</h1>
          <p>{t(locale, "chat_subtitle")}</p>
        </div>
        <span className="tw-wordmark">Pharma</span>
        <span className="tw-live" title={t(locale, "chat_updates")}>
          <span className={online ? "tw-dot" : "tw-dot tw-dot-off"} aria-hidden />
          {online ? t(locale, "chat_updates") : t(locale, "offline_badge")}
          {queued ? <b className="tw-queued">{queued}</b> : null}
        </span>
      </header>

      <div className="tw-body">
        <aside className={`tw-list ${thread ? "tw-hide-phone" : ""}`} aria-label={t(locale, "chat_back")}>
          <div className="tw-list-head">
            <div>
              <h2>{ar ? "المحادثات" : "Chats"}{unreadTotal ? <span className="tw-pill">{unreadTotal}</span> : null}</h2>
            </div>
            <button type="button" className="tw-new" onClick={() => { setNewMode("direct"); setSelected([]); setSearch(""); setError(""); }}
                    aria-label={t(locale, "chat_new")} title={t(locale, "chat_new")}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>
            </button>
          </div>
          <label className="tw-search">
            <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></svg>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t(locale, "chat_search")} aria-label={t(locale, "chat_search")} />
          </label>
          <div className="tw-filters" role="tablist">
            {(["all", "unread", "groups", "fav"] as const).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={filter === key}
                      className={filter === key ? "tw-chip tw-chip-on" : "tw-chip"}
                      onClick={() => setFilter(key)} data-testid={`tawasul-filter-${key}`}>
                {t(locale, key === "all" ? "chat_filter_all" : key === "unread" ? "chat_filter_unread"
                  : key === "groups" ? "chat_filter_groups" : "chat_filter_fav")}
              </button>
            ))}
          </div>
          {/* The archive is a place, not a filter: it keeps its count and its own way back. */}
          {archivedCount > 0 || showArchived ? (
            <button type="button" className={showArchived ? "tw-archive-row tw-archive-on" : "tw-archive-row"}
                    onClick={() => setShowArchived((v) => !v)} data-testid="tawasul-archive-row"
                    aria-pressed={showArchived}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M3 7h18v4H3z" /><path d="M5 11v9h14v-9" /><path d="M10 15h4" /></svg>
              <span>{t(locale, "chat_archived_row")}</span>
              <b>{archivedCount}</b>
            </button>
          ) : null}
          <div className="tw-convos">
            {visible.map((c) => {
              const mine = c.last_sender_id === meId;
              // What the last message actually was, in the shop's language: a voice note says how
              // long it is, a photo says it is a photo, a shared item says it is an item. The line
              // never pretends a preview is the message when the message is a picture.
              const kindWord = c.last_message_type === "photo" ? t(locale, "chat_type_photo")
                : c.last_message_type === "voice" ? t(locale, "chat_type_voice")
                : c.last_message_type === "file" ? t(locale, "chat_type_file")
                : c.last_message_type === "location" ? t(locale, "chat_type_location")
                : c.last_message_type === "product" ? t(locale, "chat_item")
                : null;
              const preview = kindWord ? `${kindWord}${c.last_message ? " · " + c.last_message : ""}` : (c.last_message || sub(c));
              const prefix = mine ? `${t(locale, "chat_you")}: ` : (c.kind === "group" && c.last_sender_name ? `${c.last_sender_name.split(" ")[0]}: ` : "");
              const open = swiped?.id === c.id ? swiped.dx : 0;
              return (
                <div key={c.id} className="tw-swipe" data-testid={`tawasul-row-${c.kind}`}>
                  {/* Pulling a row aside is the quickest way to pin or file a chat; the buttons behind
                      it are real buttons, so the same two actions are reachable without a gesture. */}
                  <div className="tw-swipe-actions" aria-hidden={open === 0}>
                    <button type="button" onClick={() => flag(c.id, { pinned: !c.pinned_at })}
                            data-testid={`tawasul-pin-${c.id}`}>{t(locale, c.pinned_at ? "chat_unpin" : "chat_pin")}</button>
                    <button type="button" onClick={() => flag(c.id, { archived: !c.archived_at })}
                            data-testid={`tawasul-archive-${c.id}`}>{t(locale, c.archived_at ? "chat_unarchive" : "chat_archive")}</button>
                  </div>
                  <button type="button" onClick={() => { setActiveId(c.id); setThread(true); setSwiped(null); }}
                          onTouchStart={(e) => { const x = e.touches[0].clientX; (e.currentTarget as any)._x = x; }}
                          onTouchMove={(e) => {
                            const start = (e.currentTarget as any)._x as number | undefined;
                            if (start == null) return;
                            const dx = e.touches[0].clientX - start;
                            if (Math.abs(dx) < 6) return;
                            setSwiped({ id: c.id, dx: Math.max(-120, Math.min(120, dx)) });
                          }}
                          onTouchEnd={() => {
                            setSwiped((cur) => (cur && cur.id === c.id && Math.abs(cur.dx) < 44 ? null : cur && cur.id === c.id ? { id: c.id, dx: cur.dx > 0 ? 112 : -112 } : cur));
                          }}
                          style={open ? { transform: `translateX(${open}px)` } : undefined}
                          className={(c.id === activeId ? "tw-convo tw-convo-on" : "tw-convo") + (open ? " tw-convo-swiped" : "")}
                          data-testid={`tawasul-convo-${c.kind}`}>
                    <span className={c.kind === "group" ? "tw-avatar tw-avatar-group" : "tw-avatar"} aria-hidden>
                      {c.kind === "group"
                        ? <svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3" /><path d="M3 19c0-2.6 2.7-4 6-4s6 1.4 6 4" /><circle cx="17" cy="10" r="2.4" /><path d="M15.4 15.4c2.6.3 4.6 1.5 4.6 3.6" /></svg>
                        : initials(title(c))}
                    </span>
                    <span className="tw-convo-text">
                      <span className="tw-convo-top">
                        <b>{title(c)}{c.pinned_at ? <i className="tw-pinned" aria-label={t(locale, "chat_pin")}>📌</i> : null}</b>
                        <span className="tw-stamp">{listStamp(c.last_message_at)}</span>
                      </span>
                      <span className="tw-convo-bottom">
                        <span className="tw-preview">
                          {c.match && search.trim()
                            ? <><b className="tw-match-who">{c.match.sender_name.split(" ")[0]}: </b>{c.match.body}</>
                            : <>{prefix}{preview}</>}
                        </span>
                        {c.unread_count > 0
                          ? <span className="tw-unread">{c.unread_count}</span>
                          : mine && c.last_message_at
                            ? <span className="tw-tick" aria-label={t(locale, "chat_sent")}>✓✓</span>
                            : null}
                      </span>
                    </span>
                  </button>
                </div>
              );
            })}
            {!visible.length ? (
              <div className="tw-empty-list">
                <IphoneMark size={40} />
                <p className="tw-empty-title">{t(locale, "chat_empty_list")}</p>
                <p className="tw-empty-hint">{t(locale, "chat_empty_list_hint")}</p>
              </div>
            ) : null}
          </div>
        </aside>

        <section className={`tw-thread ${thread ? "tw-thread-on" : ""}`} aria-live="polite">
          {active ? (
            <>
              <div className="tw-thread-head">
                <button type="button" className="tw-back" onClick={() => setThread(false)} aria-label={t(locale, "chat_back")}>
                  <svg viewBox="0 0 24 24" aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
                </button>
                <span className={active.kind === "group" ? "tw-avatar tw-avatar-group" : "tw-avatar"} aria-hidden>
                  {active.kind === "group"
                    ? <svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3" /><path d="M3 19c0-2.6 2.7-4 6-4s6 1.4 6 4" /><circle cx="17" cy="10" r="2.4" /><path d="M15.4 15.4c2.6.3 4.6 1.5 4.6 3.6" /></svg>
                    : title(active).trim().slice(0, 1)}
                </span>
                <div className="tw-thread-title">
                  <h2>{title(active)}</h2>
                  <p>{sub(active)}</p>
                </div>
              </div>
              <div className="tw-messages" data-testid="tawasul-messages">
                {thisThread.map((m, i) => {
                  const mine = m.sender_id === meId;
                  const newDay = i === 0 || cairoDay(thisThread[i - 1].created_at) !== cairoDay(m.created_at);
                  const read = m.receipts?.some((r) => r.read_at);
                  return (
                    <div key={m.id} className="tw-msg-wrap">
                      {newDay ? <div className="tw-day">{dayLabel(m.created_at)}</div> : null}
                      <div className={`${mine ? "tw-msg tw-msg-mine" : "tw-msg"}${m.message_type === "announcement" ? " tw-msg-notice" : ""}`}>
                        {m.message_type === "announcement" ? <p className="tw-notice">{ar ? "تعليمات وتحديثات" : "Instruction / update"}</p> : null}
                        {!mine ? <p className="tw-sender">{m.sender_name}</p> : null}
                        {m.message_type === "product" && m.product_snapshot ? (
                          <div className="tw-card">
                            <div className="tw-card-head">
                              <span className="tw-card-mark" aria-hidden>
                                <svg viewBox="0 0 24 24"><path d="M4 8l8-4 8 4v8l-8 4-8-4z" /><path d="M4 8l8 4 8-4M12 12v8" /></svg>
                              </span>
                              <span className="tw-card-name">{ar ? m.product_snapshot.name_ar : m.product_snapshot.name_en}</span>
                            </div>
                            <div className="tw-card-row"><span>{t(locale, "chat_price")}</span><b>{money(locale, m.product_snapshot.price)}</b></div>
                            <div className="tw-card-row"><span>{t(locale, "chat_stock")}</span><b>{qty(locale, Number(m.product_snapshot.stock))}</b></div>
                            <p className="tw-card-meta">{m.product_snapshot.sku}{bilingual(m.product_snapshot.form, locale) ? ` · ${bilingual(m.product_snapshot.form, locale)}` : ""}{m.product_snapshot.unit ? ` · ${m.product_snapshot.unit}` : ""}</p>
                          </div>
                        ) : null}
                        {m.body && m.message_type !== "product" ? <p className="tw-text">{m.body}</p> : null}
                        <div className="tw-meta">
                          <span>{clock(m.created_at)}</span>
                          {mine ? (
                            m.local === "queued" ? <span className="tw-state">{t(locale, "chat_queued")}</span>
                              : m.local === "sending" ? <span className="tw-state">···</span>
                              : m.local === "failed" ? (
                                <button type="button" className="tw-state tw-state-bad" onClick={() => void retry(m)}>{t(locale, "chat_failed")} · {t(locale, "chat_retry")}</button>
                              ) : <span className={read ? "tw-tick tw-tick-read" : "tw-tick"} aria-label={read ? t(locale, "chat_read") : t(locale, "chat_sent")}>{read ? "✓✓" : "✓"}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!thisThread.length ? (
                  <div className="tw-empty-thread">
                    <p className="tw-empty-title">{t(locale, "chat_no_messages_yet")}</p>
                    <p className="tw-empty-hint">{t(locale, "chat_no_messages_hint")}</p>
                  </div>
                ) : null}
                <div ref={bottom} />
              </div>
              <form className="tw-composer" onSubmit={send}>
                <button type="button" className="tw-attach" onClick={() => { setSharing(true); setItemQuery(""); }} aria-label={t(locale, "chat_share_item")} title={t(locale, "chat_share_item")}>
                  <svg viewBox="0 0 24 24" aria-hidden><path d="M4 8l8-4 8 4v8l-8 4-8-4z" /><path d="M4 8l8 4 8-4M12 12v8" /></svg>
                </button>
                <button type="button" className={urgent ? "tw-attach tw-attach-on" : "tw-attach"} onClick={() => setUrgent((v) => !v)} aria-pressed={urgent}
                        aria-label={ar ? "إرسال كتعليمات أو تحديث" : "Send as instruction or update"} title={ar ? "تعليمات وتحديثات" : "Instruction / update"} data-testid="tawasul-notice">
                  <svg viewBox="0 0 24 24" aria-hidden><path d="M4 10v4h4l9 5V5l-9 5z" /><path d="M20 9v6M8 14l1.5 6H12" /></svg>
                </button>
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={1} maxLength={4000}
                          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                          placeholder={t(locale, "chat_placeholder")} aria-label={t(locale, "chat_placeholder")} className="tw-input" />
                <button type="submit" className="tw-send" disabled={!draft.trim() || busy} aria-label={t(locale, "chat_send")}>
                  <svg viewBox="0 0 24 24" aria-hidden><path d="m21 3-9 18-3-7-7-3z" /><path d="M21 3 9 14" /></svg>
                </button>
              </form>
              {error ? <p className="tw-error">{error}</p> : null}
            </>
          ) : (
            <div className="tw-empty-thread tw-empty-big">
              <IphoneMark size={96} label={t(locale, "chat_title")} />
              <p className="tw-empty-title">{t(locale, "chat_empty_thread")}</p>
              <p className="tw-empty-hint">{t(locale, "chat_empty_thread_hint")}</p>
            </div>
          )}
        </section>
      </div>

      {newMode ? (
        <div className="tw-sheet-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setNewMode(null); }}>
          <div className="tw-sheet" role="dialog" aria-modal="true" aria-label={t(locale, newMode === "group" ? "chat_new_group_title" : "chat_new_direct_title")}>
            <div className="tw-sheet-head">
              <h3>{t(locale, newMode === "group" ? "chat_new_group_title" : "chat_new_direct_title")}</h3>
              <button type="button" className="tw-sheet-x" onClick={() => setNewMode(null)} aria-label={ar ? "إغلاق" : "Close"}>
                <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <div className="tw-sheet-body">
              <div className="tw-filters" role="tablist">
                {(["direct", "group"] as const).map((kind) => (
                  <button key={kind} type="button" role="tab" aria-selected={newMode === kind} data-testid={`tawasul-new-${kind}`}
                          className={newMode === kind ? "tw-chip tw-chip-on" : "tw-chip"}
                          onClick={() => { setNewMode(kind); setSelected([]); setError(""); }}>
                    {kind === "direct" ? (ar ? "شات خاص" : "Private chat") : (ar ? "جروب" : "Group")}
                  </button>
                ))}
              </div>
              {newMode === "group" ? (
                <input className="tw-field" value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} placeholder={t(locale, "chat_group_name")} aria-label={t(locale, "chat_group_name")} maxLength={80} />
              ) : null}
              <input className="tw-field" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t(locale, "chat_pick_people")} aria-label={t(locale, "chat_pick_people")} />
              <div className="tw-people">
                {people.map((p) => {
                  const on = selected.includes(p.id);
                  return (
                    <button key={p.id} type="button" className={on ? "tw-person tw-person-on" : "tw-person"}
                            onClick={() => setSelected((old) => old.includes(p.id) ? old.filter((x) => x !== p.id) : newMode === "direct" ? [p.id] : [...old, p.id].slice(0, 49))}>
                      <span className="tw-avatar tw-avatar-sm" aria-hidden>{p.name.trim().slice(0, 1)}</span>
                      <span className="tw-person-text">
                        <b>{p.name}</b>
                        <span>{roleLabel(p.role)} · {ar ? p.branch_name_ar : p.branch_name_en}</span>
                      </span>
                      <span className={on ? "tw-check tw-check-on" : "tw-check"} aria-hidden>
                        {on ? <svg viewBox="0 0 24 24"><path d="m5 13 4 4 10-10" /></svg> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
              {error ? <p className="tw-error">{error}</p> : null}
              <div className="tw-sheet-foot">
                <span className="tw-count">{selected.length} {t(locale, "chat_selected")}</span>
                <button type="button" className="tw-primary" onClick={() => void startConversation()}
                        disabled={busy || selected.length < (newMode === "group" ? 2 : 1)}>
                  {t(locale, "chat_start")}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {sharing ? (
        <div className="tw-sheet-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setSharing(false); }}>
          <div className="tw-sheet" role="dialog" aria-modal="true" aria-label={t(locale, "chat_share_title")}>
            <div className="tw-sheet-head">
              <h3>{t(locale, "chat_share_title")}</h3>
              <button type="button" className="tw-sheet-x" onClick={() => setSharing(false)} aria-label={ar ? "إغلاق" : "Close"}>
                <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <div className="tw-sheet-body">
              <input className="tw-field" autoFocus value={itemQuery} onChange={(e) => setItemQuery(e.target.value)}
                     placeholder={t(locale, "chat_share_search")} aria-label={t(locale, "chat_share_search")} />
              <div className="tw-items">
                {items.map((item) => (
                  <button key={item.id} type="button" className="tw-item" onClick={() => void shareItem(item)}>
                    <span className="tw-item-mark" aria-hidden>
                      <svg viewBox="0 0 24 24"><path d="M4 8l8-4 8 4v8l-8 4-8-4z" /><path d="M4 8l8 4 8-4M12 12v8" /></svg>
                    </span>
                    <span className="tw-item-text">
                      <b>{ar ? item.name_ar : item.name_en}</b>
                      <span>{item.sku}{bilingual(item.form, locale) ? ` · ${bilingual(item.form, locale)}` : ""}{item.unit ? ` · ${item.unit}` : ""}</span>
                    </span>
                    <span className="tw-item-figures">
                      <b>{money(locale, item.price)}</b>
                      <span>{qty(locale, Number(item.stock))}</span>
                    </span>
                  </button>
                ))}
                {itemQuery.trim().length >= 2 && !items.length ? <p className="tw-empty-hint tw-pad">{t(locale, "chat_no_items")}</p> : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
