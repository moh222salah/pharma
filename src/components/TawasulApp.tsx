"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t, type Locale } from "@/lib/i18n";
import { bilingual } from "@/lib/lexicon";
import { IphoneMark } from "./IphoneMark";
import { Bubble } from "./tawasul/Bubble";
import { Composer, type Outgoing } from "./tawasul/Composer";
import { I, Ticks } from "./tawasul/icons";
import {
  cairoDay, clock, dayLabel, hue, listStamp, money, preview, qty, REACTIONS, s,
  type Conversation, type Item, type Msg, type OutboxItem, type Person,
} from "./tawasul/util";
import "./tawasul/tawasul.css";

const OUTBOX_KEY = "pharma-tawasul-outbox-v1";

type Sheet =
  | { kind: "new" } | { kind: "share" } | { kind: "info" }
  | { kind: "menu"; m: Msg } | { kind: "forward"; m: Msg } | { kind: "reactions"; m: Msg }
  | { kind: "convo"; c: Conversation } | null;

function Avatar({ c, name, id, online, small }: { c?: Conversation; name: string; id: string; online?: boolean; small?: boolean }) {
  return (
    <span className={`tw-avatar${small ? " tw-avatar-sm" : ""}`} style={{ ["--h" as string]: hue(id) }} aria-hidden>
      {c?.kind === "group" ? <I name="group" /> : name.trim().slice(0, 1)}
      {online ? <i className="tw-online" /> : null}
    </span>
  );
}

function SheetBox({ title, onClose, locale, children, testid }: { title: string; onClose: () => void; locale: Locale; children: React.ReactNode; testid?: string }) {
  return createPortal(
    <div className="tw-sheet-back" dir={locale === "ar" ? "rtl" : "ltr"} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tw-sheet" role="dialog" aria-modal="true" aria-label={title} data-testid={testid}>
        <div className="tw-sheet-head">
          <h3>{title}</h3>
          <button type="button" className="tw-sheet-x" onClick={onClose} aria-label={s(locale, "close")}><I name="close" /></button>
        </div>
        <div className="tw-sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function TawasulApp({ locale, meId, meName }: { locale: Locale; meId: string; meName: string }) {
  const ar = locale === "ar";
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "unread" | "groups">("all");
  const [showArchived, setShowArchived] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [peopleQuery, setPeopleQuery] = useState("");
  const [newKind, setNewKind] = useState<"direct" | "group">("direct");
  const [selected, setSelected] = useState<string[]>([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [itemQuery, setItemQuery] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(true);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [typing, setTyping] = useState<string[]>([]);
  const [replying, setReplying] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [lens, setLens] = useState<null | { q: string; starred: boolean }>(null);
  const [found, setFound] = useState<Msg[]>([]);
  const [readMark, setReadMark] = useState<string | null>(null);
  const [away, setAway] = useState(0);
  const [atBottom, setAtBottom] = useState(true);
  const [image, setImage] = useState("");
  const [flash, setFlash] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [phone, setPhone] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const cursor = useRef<string | null>(null);
  const activeRef = useRef("");
  const stick = useRef(true);
  const polling = useRef(false);
  const press = useRef<{ timer: number; fired: boolean }>({ timer: 0, fired: false });
  activeRef.current = activeId;
  const active = conversations.find((c) => c.id === activeId) ?? null;
  const other = active?.kind === "direct" ? active.participants?.find((p) => p.id !== meId) : undefined;
  const thread = useMemo(() => messages.filter((m) => m.conversation_id === activeId)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)), [messages, activeId]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const media = window.matchMedia("(max-width: 899px)");
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // A message written in a dead spot is still on the device after a reload, and says so.
  useEffect(() => {
    try {
      const saved: OutboxItem[] = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
      if (!Array.isArray(saved) || !saved.length) return;
      setOutbox(saved);
      setMessages((old) => [...old, ...saved.filter((o) => !old.some((m) => m.id === o.localId)).map<Msg>((o) => ({
        id: o.localId, conversation_id: o.conversation_id, sender_id: meId, sender_name: meName, message_type: o.message_type,
        body: o.body, created_at: o.created_at, product_snapshot: o.item ?? null, reply: o.reply, local: "queued",
      }))]);
    } catch {}
  }, [meId, meName]);

  // Pictures and recordings are too large for this storage; they wait in memory only.
  useEffect(() => {
    try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox.filter((o) => !o.file))); } catch {}
  }, [outbox]);

  const upsert = useCallback((rows: Msg[], drop?: string) => {
    setMessages((old) => {
      const byId = new Map(old.filter((m) => m.id !== drop).map((m) => [m.id, m]));
      for (const row of rows) byId.set(row.id, row);
      return [...byId.values()];
    });
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const r = await fetch("/api/tawasul/conversations", { cache: "no-store" });
      if (r.ok) setConversations((await r.json()).conversations ?? []);
    } catch {}
  }, []);

  /** The first read takes the latest page; each later one takes only what changed since. */
  const loadThread = useCallback(async (conversation: string) => {
    if (!conversation || polling.current) return;
    polling.current = true;
    const since = cursor.current;
    try {
      const r = await fetch(`/api/tawasul/messages?conversation=${conversation}${since ? `&since=${encodeURIComponent(since)}` : ""}`, { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      if (activeRef.current !== conversation) return;
      const rows: Msg[] = data.messages ?? [];
      cursor.current = data.cursor ?? cursor.current;
      setTyping(data.typing ?? []);
      if (!since) { setReadMark(data.read_mark ?? null); void loadConversations(); }
      if (rows.length) upsert(rows);
    } catch {} finally { polling.current = false; }
  }, [loadConversations, upsert]);

  // No socket can be held on this host, so the screen asks for what changed: the open thread every
  // 2.5s and the list every 5s, and nothing while the tab is hidden or the device is offline.
  useEffect(() => {
    void loadConversations();
    const id = window.setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine) void loadConversations(); }, 5000);
    return () => window.clearInterval(id);
  }, [loadConversations]);

  useEffect(() => {
    cursor.current = null; stick.current = true; polling.current = false;
    setTyping([]); setReplying(null); setEditing(null); setLens(null); setReadMark(null); setAway(0); setAtBottom(true); setError("");
    if (!activeId) return;
    void loadThread(activeId);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) void loadThread(activeId);
    }, 2500);
    return () => window.clearInterval(id);
  }, [activeId, loadThread]);

  // On a phone the open conversation is a screen of its own, and the system's back leaves it.
  const open = useCallback((id: string) => {
    if (window.matchMedia("(max-width: 899px)").matches && !activeRef.current) window.history.pushState(null, "", window.location.href);
    setActiveId(id);
  }, []);
  const close = useCallback(() => { window.history.back(); }, []);
  useEffect(() => {
    const onPop = () => { setActiveId(""); setSheet(null); setImage(""); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const full = phone && !!activeId;
  useEffect(() => {
    if (!full) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, [full]);

  const lastKey = thread.length ? thread[thread.length - 1].id : "";
  const seen = useRef("");
  useEffect(() => {
    const el = scroller.current;
    if (!el || !lastKey) { seen.current = lastKey; return; }
    const last = thread[thread.length - 1];
    if (stick.current || last.local === "sending") el.scrollTop = el.scrollHeight;
    else if (seen.current && seen.current !== lastKey && last.sender_id !== meId) setAway((n) => n + 1);
    seen.current = lastKey;
  }, [lastKey, typing.length, full]); // eslint-disable-line react-hooks/exhaustive-deps

  const toBottom = () => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setAway(0);
  };
  const jump = (id: string) => {
    setLens(null);
    window.setTimeout(() => {
      document.getElementById(`tw-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      setFlash(id);
      window.setTimeout(() => setFlash(""), 1400);
    }, 60);
  };

  useEffect(() => {
    if (sheet?.kind !== "new") return;
    const id = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/tawasul/users?q=${encodeURIComponent(peopleQuery)}`, { cache: "no-store" });
        if (r.ok) setPeople((await r.json()).users ?? []);
      } catch {}
    }, 200);
    return () => window.clearTimeout(id);
  }, [peopleQuery, sheet?.kind]);

  useEffect(() => {
    if (sheet?.kind !== "share" || itemQuery.trim().length < 2) { setItems([]); return; }
    const id = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/tawasul/products?q=${encodeURIComponent(itemQuery)}`, { cache: "no-store" });
        if (r.ok) setItems((await r.json()).products ?? []);
      } catch {}
    }, 250);
    return () => window.clearTimeout(id);
  }, [itemQuery, sheet?.kind]);

  useEffect(() => {
    if (!lens || !activeId || (!lens.starred && lens.q.trim().length < 2)) { setFound([]); return; }
    const id = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/tawasul/messages?conversation=${activeId}&${lens.starred ? "starred=1" : `q=${encodeURIComponent(lens.q.trim())}`}`, { cache: "no-store" });
        if (r.ok) setFound((await r.json()).messages ?? []);
      } catch {}
    }, 250);
    return () => window.clearTimeout(id);
  }, [lens, activeId]);

  /** A refusal by the server is final and says so; a broken line keeps the message waiting. */
  const deliver = useCallback(async (payload: OutboxItem) => {
    try {
      const r = await fetch("/api/tawasul/messages", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conversation_id: payload.conversation_id, body: payload.body, message_type: payload.message_type,
          product_id: payload.product_id, reply_to: payload.reply_to, file: payload.file,
          client_id: payload.localId.replace(/^local-/, ""),
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (r.status >= 400 && r.status < 500) {
          setMessages((old) => old.map((m) => (m.id === payload.localId ? { ...m, local: "failed" } : m)));
          setOutbox((o) => o.filter((x) => x.localId !== payload.localId));
          return;
        }
        throw new Error("net");
      }
      upsert([data.message], payload.localId);
      setOutbox((o) => o.filter((x) => x.localId !== payload.localId));
      void loadConversations();
    } catch {
      setMessages((old) => old.map((m) => (m.id === payload.localId ? { ...m, local: "queued" } : m)));
      setOutbox((o) => (o.some((x) => x.localId === payload.localId) ? o : [...o, payload]));
    }
  }, [loadConversations, upsert]);

  const flush = useCallback(async () => {
    if (!navigator.onLine) return;
    for (const item of outbox) await deliver(item);
  }, [outbox, deliver]);

  useEffect(() => {
    const onOnline = () => { setOnline(true); void flush(); };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const id = window.setInterval(() => { if (navigator.onLine && outbox.length) void flush(); }, 20000);
    return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); window.clearInterval(id); };
  }, [flush, outbox.length]);

  const push = (out: Outgoing & { product_id?: string; item?: Item }) => {
    if (!activeId) return;
    const localId = `local-${crypto.randomUUID()}`;
    const reply = replying ? { id: replying.id, sender_name: replying.sender_name, message_type: replying.message_type, body: replying.body } : null;
    const payload: OutboxItem = {
      localId, conversation_id: activeId, body: out.body, message_type: out.message_type, product_id: out.product_id, item: out.item,
      file: out.file, reply_to: reply?.id, reply, created_at: new Date().toISOString(),
    };
    stick.current = true;
    setReplying(null); setReadMark(null); setError("");
    upsert([{
      id: localId, conversation_id: activeId, sender_id: meId, sender_name: meName, message_type: out.message_type, body: out.body,
      created_at: payload.created_at, product_snapshot: out.item ?? null, reply, local: "sending", localUrl: out.localUrl,
      file: out.file ? { id: "", mime: out.file.mime, meta: out.file } : null,
    }]);
    void deliver(payload);
  };

  const retry = (message: Msg) => {
    const item = outbox.find((o) => o.localId === message.id);
    if (!item) return;
    upsert([{ ...message, local: "sending" }]);
    void deliver(item);
  };

  const act = async (id: string, action: string, extra: Record<string, unknown> = {}) => {
    setSheet(null);
    try {
      const r = await fetch("/api/tawasul/messages", {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, action, ...extra }),
      });
      if (!r.ok) throw new Error("failed");
      upsert([(await r.json()).message]);
      if (lens) setLens({ ...lens });
    } catch { setError(s(locale, "failedAction")); }
  };
  const react = (m: Msg, emoji: string) => void act(m.id, "react", { emoji: m.reactions?.some((r) => r.user_id === meId && r.emoji === emoji) ? "" : emoji });

  const forward = async (m: Msg, conversation: string) => {
    setSheet(null);
    try {
      const r = await fetch("/api/tawasul/messages", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversation_id: conversation, forward_of: m.id, client_id: crypto.randomUUID() }),
      });
      if (!r.ok) throw new Error("failed");
      upsert([(await r.json()).message]);
      stick.current = true;
      open(conversation);
    } catch { setError(s(locale, "failedAction")); }
  };

  const flag = async (c: Conversation, change: { pinned?: boolean; muted?: boolean; archived?: boolean }) => {
    setSheet(null);
    setConversations((old) => old.map((x) => (x.id === c.id ? { ...x, ...change } : x)));
    try {
      await fetch("/api/tawasul/conversations", {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversation_id: c.id, ...change }),
      });
    } catch {}
    void loadConversations();
  };

  const typingSignal = useCallback((on: boolean) => {
    if (!activeRef.current || !navigator.onLine) return;
    void fetch("/api/tawasul/typing", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversation_id: activeRef.current, typing: on }),
    }).catch(() => {});
  }, []);

  const startNew = () => { setNewKind("direct"); setSelected([]); setPeopleQuery(""); setGroupTitle(""); setError(""); setSheet({ kind: "new" }); };
  const startConversation = async () => {
    if (selected.length < (newKind === "group" ? 2 : 1) || busy) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/tawasul/conversations", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: newKind, title: groupTitle, participant_ids: selected }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error("failed");
      await loadConversations();
      setSheet(null);
      open(data.id);
    } catch { setError(t(locale, "chat_err_create")); }
    finally { setBusy(false); }
  };

  const title = useCallback((c: Conversation) => {
    if (c.kind === "group") return c.title || t(locale, "chat_group_default");
    return c.participants?.find((p) => p.id !== meId)?.name || t(locale, "chat_private");
  }, [locale, meId]);

  const roleLabel = (role: string) =>
    role === "owner" ? t(locale, "chat_role_owner") : role === "manager" ? t(locale, "chat_role_manager")
      : role === "pharmacist" ? t(locale, "chat_role_pharmacist") : t(locale, "chat_role_cashier");

  const subtitle = () => {
    if (!active) return "";
    if (typing.length) return active.kind === "group" ? `${typing[0]}: ${s(locale, "typing")}` : s(locale, "typing");
    if (active.kind === "group") return active.participants.map((p) => (p.id === meId ? s(locale, "you") : p.name)).join(ar ? "، " : ", ");
    if (other?.online) return s(locale, "online");
    if (other?.seen_at) return `${s(locale, "lastSeen")} ${listStamp(locale, other.seen_at)}`;
    return other ? (ar ? other.branch_ar : other.branch_en) : "";
  };

  const live = conversations.filter((c) => !c.archived);
  const archivedCount = conversations.length - live.length;
  const unreadTotal = live.filter((c) => c.unread_count > 0).length;
  const visible = conversations.filter((c) => {
    const q = search.trim().toLowerCase();
    if (q) return title(c).toLowerCase().includes(q) || (c.last_message ?? "").toLowerCase().includes(q);
    if (!!c.archived !== showArchived) return false;
    if (filter === "unread") return c.unread_count > 0;
    if (filter === "groups") return c.kind === "group";
    return true;
  });

  const firstUnread = readMark ? thread.find((m) => m.sender_id !== meId && Date.parse(m.created_at) > Date.parse(readMark))?.id : undefined;
  const shown = lens && (lens.starred || lens.q.trim().length >= 2) ? found : thread;

  const conversationView = active ? (
    <>
      <div className="tw-thread-head">
        <button type="button" className="tw-back" onClick={close} aria-label={t(locale, "chat_back")}><I name="back" /></button>
        <button type="button" className="tw-who" onClick={() => setSheet({ kind: "info" })}>
          <Avatar c={active} name={title(active)} id={other?.id ?? active.id} online={other?.online} small />
          <span className="tw-thread-title">
            <b>{title(active)}</b>
            <span className={typing.length || other?.online ? "live" : ""}>{subtitle()}</span>
          </span>
        </button>
        <button type="button" className="tw-icon" onClick={() => setLens((l) => (l && !l.starred ? null : { q: "", starred: false }))} aria-label={s(locale, "searchIn")}><I name="search" /></button>
        <button type="button" className="tw-icon" onClick={() => setSheet({ kind: "info" })} aria-label={s(locale, "more")}><I name="dots" /></button>
      </div>
      {lens ? (
        <div className="tw-lens">
          {lens.starred ? <b><I name="star" fill />{s(locale, "starredList")}</b>
            : <input className="tw-field" autoFocus value={lens.q} onChange={(e) => setLens({ q: e.target.value, starred: false })} placeholder={s(locale, "searchIn")} aria-label={s(locale, "searchIn")} />}
          <button type="button" className="tw-icon" onClick={() => setLens(null)} aria-label={s(locale, "close")}><I name="close" /></button>
        </div>
      ) : null}
      <div className="tw-stage">
        <div className="tw-messages" data-testid="tawasul-messages" ref={scroller}
             onScroll={(e) => {
               const el = e.currentTarget;
               const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
               stick.current = bottom;
               setAtBottom(bottom);
               if (bottom) setAway(0);
             }}>
          <div className="tw-spacer" />
          {shown.map((m, i) => {
            const newDay = i === 0 || cairoDay(shown[i - 1].created_at) !== cairoDay(m.created_at);
            return (
              <div key={m.id} className="tw-msg-wrap">
                {newDay ? <div className="tw-day">{dayLabel(locale, m.created_at)}</div> : null}
                {!lens && m.id === firstUnread ? <div className="tw-unread-line">{s(locale, "unreadHere")}</div> : null}
                <Bubble m={m} mine={m.sender_id === meId} group={active.kind === "group"} locale={locale} flash={flash === m.id}
                        tail={newDay || shown[i - 1].sender_id !== m.sender_id}
                        onMenu={(x) => { setConfirmDelete(false); setSheet({ kind: "menu", m: x }); }}
                        onReply={(x) => { setEditing(null); setReplying(x); }} onRetry={retry} onImage={setImage} onJump={jump}
                        onReactions={(x) => setSheet({ kind: "reactions", m: x })} />
              </div>
            );
          })}
          {!shown.length ? (
            <div className="tw-empty-thread">
              <p className="tw-empty-title">{lens ? s(locale, "noResults") : t(locale, "chat_no_messages_yet")}</p>
              {!lens ? <p className="tw-empty-hint">{t(locale, "chat_no_messages_hint")}</p> : null}
            </div>
          ) : null}
          {typing.length && !lens ? <div className="tw-typing" aria-label={s(locale, "typing")}><i /><i /><i /></div> : null}
        </div>
        {!atBottom && !lens ? (
          <button type="button" className="tw-down" onClick={toBottom} aria-label={s(locale, "down")}>
            <I name="down" />{away ? <b>{away}</b> : null}
          </button>
        ) : null}
      </div>
      {error ? <p className="tw-error" role="alert">{error}</p> : null}
      <Composer key={active.id} locale={locale} conversationId={active.id} replying={replying} editing={editing}
                onCancel={() => { setReplying(null); setEditing(null); }} onSend={push}
                onEdit={(m, body) => { setEditing(null); void act(m.id, "edit", { body }); }}
                onShareItem={() => { setItemQuery(""); setSheet({ kind: "share" }); }} onTyping={typingSignal} onError={setError} />
    </>
  ) : (
    <div className="tw-empty-thread tw-empty-big">
      <IphoneMark size={96} label={t(locale, "chat_title")} />
      <p className="tw-empty-title">{t(locale, "chat_empty_thread")}</p>
      <p className="tw-empty-hint">{t(locale, "chat_empty_thread_hint")}</p>
    </div>
  );

  const menu = sheet?.kind === "menu" ? sheet.m : null;
  const menuMine = menu?.sender_id === meId;
  const age = menu ? (Date.now() - Date.parse(menu.created_at)) / 60000 : 0;
  const reactionList = sheet?.kind === "reactions" ? messages.find((m) => m.id === sheet.m.id)?.reactions ?? [] : [];

  return (
    <div className="tw-app" dir={ar ? "rtl" : "ltr"} data-testid="tawasul-app">
      <header className="tw-head">
        <IphoneMark size={42} label={t(locale, "chat_title")} />
        <div className="tw-head-text">
          <h1>{t(locale, "chat_title")}</h1>
          <p>{t(locale, "chat_subtitle")}</p>
        </div>
        <span className="tw-live" title={t(locale, "chat_updates")}>
          <span className={online ? "tw-dot" : "tw-dot tw-dot-off"} aria-hidden />
          {online ? s(locale, "online") : t(locale, "offline_badge")}
          {outbox.length ? <b className="tw-queued">{outbox.length}</b> : null}
        </span>
      </header>

      <div className="tw-body">
        <aside className="tw-list">
          <label className="tw-search">
            <I name="search" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t(locale, "chat_search")} aria-label={t(locale, "chat_search")} />
          </label>
          <div className="tw-filters" role="tablist">
            {(["all", "unread", "groups"] as const).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={filter === key}
                      className={filter === key ? "tw-chip tw-chip-on" : "tw-chip"} onClick={() => setFilter(key)}>
                {t(locale, key === "all" ? "chat_filter_all" : key === "unread" ? "chat_filter_unread" : "chat_filter_groups")}
                {key === "unread" && unreadTotal ? <b>{unreadTotal}</b> : null}
              </button>
            ))}
          </div>
          <div className="tw-convos">
            {showArchived || archivedCount ? (
              <button type="button" className="tw-archived" onClick={() => setShowArchived((v) => !v)}>
                <I name={showArchived ? "back" : "archive"} /><span>{s(locale, "archived")}</span><b>{archivedCount}</b>
              </button>
            ) : null}
            {visible.map((c) => {
              const mine = c.last_sender_id === meId;
              const peer = c.kind === "direct" ? c.participants?.find((p) => p.id !== meId) : undefined;
              const typingNow = c.typing?.length ? c.typing[0] : "";
              const cancel = () => window.clearTimeout(press.current.timer);
              return (
                <button key={c.id} type="button" data-testid={`tawasul-convo-${c.kind}`}
                        className={`tw-convo${c.id === activeId ? " tw-convo-on" : ""}${c.unread_count > 0 ? " tw-convo-new" : ""}`}
                        onClick={() => { if (!press.current.fired) open(c.id); press.current.fired = false; }}
                        onContextMenu={(e) => { e.preventDefault(); setSheet({ kind: "convo", c }); }}
                        onTouchStart={() => { press.current.fired = false; press.current.timer = window.setTimeout(() => { press.current.fired = true; setSheet({ kind: "convo", c }); }, 500); }}
                        onTouchMove={cancel} onTouchEnd={cancel}>
                  <Avatar c={c} name={title(c)} id={peer?.id ?? c.id} online={peer?.online} />
                  <span className="tw-convo-text">
                    <span className="tw-convo-top">
                      <b>{title(c)}</b>
                      <span className="tw-stamp">{listStamp(locale, c.last_message_at)}</span>
                    </span>
                    <span className="tw-convo-bottom">
                      <span className={typingNow ? "tw-preview live" : "tw-preview"}>
                        {!typingNow && mine && c.last_message_at ? <Ticks state={c.last_read ? "read" : "sent"} /> : null}
                        <span>
                          {typingNow ? s(locale, "typing")
                            : c.last_message_at
                              ? `${c.kind === "group" && !mine && c.last_sender_name ? `${c.last_sender_name}: ` : ""}${preview(locale, c.last_message_type, c.last_message)}`
                              : peer ? (ar ? peer.branch_ar : peer.branch_en) : `${c.participants?.length ?? 0} ${t(locale, "chat_members")}`}
                        </span>
                      </span>
                      <span className="tw-flags">
                        {c.muted ? <I name="mute" /> : null}
                        {c.pinned ? <I name="pin" /> : null}
                        {c.unread_count > 0 ? <span className={c.muted ? "tw-unread muted" : "tw-unread"}>{c.unread_count}</span> : null}
                      </span>
                    </span>
                  </span>
                </button>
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
          <button type="button" className="tw-new" onClick={startNew} aria-label={t(locale, "chat_new")} title={t(locale, "chat_new")}><I name="compose" /></button>
        </aside>

        {!phone ? <section className="tw-thread">{conversationView}</section> : null}
      </div>

      {full && active ? createPortal(
        <section className="tw-thread tw-full" dir={ar ? "rtl" : "ltr"}>{conversationView}</section>,
        document.body,
      ) : null}

      {image ? createPortal(
        <div className="tw-lightbox" role="dialog" aria-modal="true" onClick={() => setImage("")}>
          <button type="button" aria-label={s(locale, "close")}><I name="close" /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt={s(locale, "photo")} />
        </div>,
        document.body,
      ) : null}

      {menu ? (
        <SheetBox title={preview(locale, menu.message_type, menu.body) || s(locale, "more")} onClose={() => setSheet(null)} locale={locale} testid="tawasul-menu">
          <div className="tw-react-row">
            {REACTIONS.map((e) => (
              <button key={e} type="button" className={menu.reactions?.some((r) => r.user_id === meId && r.emoji === e) ? "on" : ""} onClick={() => react(menu, e)}>{e}</button>
            ))}
          </div>
          <div className="tw-actions">
            <button type="button" onClick={() => { setEditing(null); setReplying(menu); setSheet(null); }}><I name="reply" />{s(locale, "reply")}</button>
            {menu.body ? <button type="button" onClick={() => { void navigator.clipboard?.writeText(menu.body).catch(() => {}); setSheet(null); }}><I name="copy" />{s(locale, "copy")}</button> : null}
            <button type="button" onClick={() => setSheet({ kind: "forward", m: menu })}><I name="forward" />{s(locale, "forward")}</button>
            <button type="button" onClick={() => void act(menu.id, menu.starred ? "unstar" : "star")}><I name="star" />{s(locale, menu.starred ? "unstar" : "star")}</button>
            {menuMine && age < 15 && ["text", "announcement"].includes(menu.message_type) ? (
              <button type="button" onClick={() => { setReplying(null); setEditing(menu); setSheet(null); }}><I name="compose" />{s(locale, "edit")}</button>
            ) : null}
            {menuMine && age < 48 * 60 ? (
              <button type="button" className="bad" onClick={() => { if (confirmDelete) void act(menu.id, "delete"); else setConfirmDelete(true); }}>
                <I name="trash" />{s(locale, confirmDelete ? "confirmDel" : "del")}
              </button>
            ) : null}
          </div>
          {menuMine ? (
            <div className="tw-readers">
              <b>{s(locale, "info")}</b>
              {menu.receipts?.filter((r) => r.read_at).map((r) => <p key={r.user_id}><span>{r.name}</span><span>{clock(locale, r.read_at!)}</span></p>)}
              {!menu.receipts?.some((r) => r.read_at) ? <p><span>{s(locale, "nobody")}</span></p> : null}
            </div>
          ) : null}
        </SheetBox>
      ) : null}

      {sheet?.kind === "reactions" ? (
        <SheetBox title={s(locale, "more")} onClose={() => setSheet(null)} locale={locale}>
          <div className="tw-readers">
            {reactionList.map((r) => (
              <p key={r.user_id}>
                <span>{r.user_id === meId ? s(locale, "you") : r.name}</span>
                {r.user_id === meId ? <button type="button" onClick={() => react(sheet.m, r.emoji)} aria-label={s(locale, "cancel")}>{r.emoji}</button> : <span>{r.emoji}</span>}
              </p>
            ))}
          </div>
        </SheetBox>
      ) : null}

      {sheet?.kind === "forward" ? (
        <SheetBox title={s(locale, "to")} onClose={() => setSheet(null)} locale={locale}>
          <div className="tw-people">
            {conversations.map((c) => (
              <button key={c.id} type="button" className="tw-person" onClick={() => void forward(sheet.m, c.id)}>
                <Avatar c={c} name={title(c)} id={c.participants?.find((p) => p.id !== meId)?.id ?? c.id} small />
                <span className="tw-person-text"><b>{title(c)}</b></span>
              </button>
            ))}
          </div>
        </SheetBox>
      ) : null}

      {(sheet?.kind === "info" && active) || sheet?.kind === "convo" ? (() => {
        const c = sheet.kind === "convo" ? sheet.c : active!;
        return (
          <SheetBox title={title(c)} onClose={() => setSheet(null)} locale={locale}>
            <div className="tw-actions">
              {sheet.kind === "info" ? <button type="button" onClick={() => { setLens({ q: "", starred: true }); setSheet(null); }}><I name="star" />{s(locale, "starredList")}</button> : null}
              <button type="button" onClick={() => void flag(c, { pinned: !c.pinned })}><I name="pin" />{s(locale, c.pinned ? "unpin" : "pin")}</button>
              <button type="button" onClick={() => void flag(c, { muted: !c.muted })}><I name="mute" />{s(locale, c.muted ? "unmute" : "mute")}</button>
              <button type="button" onClick={() => void flag(c, { archived: !c.archived })}><I name="archive" />{s(locale, c.archived ? "unarchive" : "archive")}</button>
            </div>
            {sheet.kind === "info" ? (
              <>
                <p className="tw-count">{s(locale, "members")}: {c.participants.length}</p>
                <div className="tw-people">
                  {c.participants.map((p) => (
                    <div key={p.id} className="tw-person">
                      <Avatar name={p.name} id={p.id} online={p.online} small />
                      <span className="tw-person-text">
                        <b>{p.id === meId ? `${p.name} (${s(locale, "you")})` : p.name}</b>
                        <span>{roleLabel(p.role)} · {ar ? p.branch_ar : p.branch_en}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </SheetBox>
        );
      })() : null}

      {sheet?.kind === "new" ? (
        <SheetBox title={t(locale, newKind === "group" ? "chat_new_group_title" : "chat_new_direct_title")} onClose={() => setSheet(null)} locale={locale}>
          <div className="tw-filters" role="tablist">
            {(["direct", "group"] as const).map((kind) => (
              <button key={kind} type="button" role="tab" aria-selected={newKind === kind} data-testid={`tawasul-new-${kind}`}
                      className={newKind === kind ? "tw-chip tw-chip-on" : "tw-chip"}
                      onClick={() => { setNewKind(kind); setSelected([]); setError(""); }}>
                {kind === "direct" ? (ar ? "شات خاص" : "Private chat") : (ar ? "جروب" : "Group")}
              </button>
            ))}
          </div>
          {newKind === "group" ? (
            <input className="tw-field" value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} placeholder={t(locale, "chat_group_name")} aria-label={t(locale, "chat_group_name")} maxLength={80} />
          ) : null}
          <input className="tw-field" value={peopleQuery} onChange={(e) => setPeopleQuery(e.target.value)} placeholder={t(locale, "chat_pick_people")} aria-label={t(locale, "chat_pick_people")} />
          <div className="tw-people">
            {people.map((p) => {
              const on = selected.includes(p.id);
              return (
                <button key={p.id} type="button" className={on ? "tw-person tw-person-on" : "tw-person"}
                        onClick={() => setSelected((old) => old.includes(p.id) ? old.filter((x) => x !== p.id) : newKind === "direct" ? [p.id] : [...old, p.id].slice(0, 49))}>
                  <Avatar name={p.name} id={p.id} small />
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
                    disabled={busy || selected.length < (newKind === "group" ? 2 : 1)}>
              {t(locale, "chat_start")}
            </button>
          </div>
        </SheetBox>
      ) : null}

      {sheet?.kind === "share" ? (
        <SheetBox title={t(locale, "chat_share_title")} onClose={() => setSheet(null)} locale={locale}>
          <input className="tw-field" autoFocus value={itemQuery} onChange={(e) => setItemQuery(e.target.value)}
                 placeholder={t(locale, "chat_share_search")} aria-label={t(locale, "chat_share_search")} />
          <div className="tw-items">
            {items.map((item) => (
              <button key={item.id} type="button" className="tw-item"
                      onClick={() => { push({ body: ar ? item.name_ar : item.name_en, message_type: "product", product_id: item.id, item }); setSheet(null); }}>
                <span className="tw-item-mark" aria-hidden><I name="box" /></span>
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
        </SheetBox>
      ) : null}
    </div>
  );
}
