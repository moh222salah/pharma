"use client";

import { activeDatePrefs } from "@/lib/dates";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import { IphoneMark } from "./IphoneMark";
import { PersonMark, roleLabel } from "./RoleMark";
import { bilingual } from "@/lib/lexicon";

type Person = { id: string; name: string; role: string; branch_name_ar: string; branch_name_en: string; avatar_url?: string | null };
type Participant = { id: string; name: string; role: string; branch_ar: string; branch_en: string; avatar_url?: string | null };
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
type Attachment = {
  id: string; mime: string; name: string; size: number;
  duration_ms?: number | null; peaks?: number[] | null; width?: number | null; height?: number | null;
};
type Reaction = { emoji: string; user_id: string; name: string };
type ReplyRef = { id: string; body: string; message_type: string; sender_name: string; deleted?: boolean };
type LinkPreview = { url: string; title: string | null; description: string | null; image: string | null; site: string };
type Msg = {
  id: string; sender_id: string; sender_name: string; message_type: string; body: string;
  /** Which conversation a message still on this device belongs to. */
  conversation_id?: string;
  created_at: string; product_snapshot: Item | null;
  receipts?: { user_id: string; read_at: string | null }[];
  reactions?: Reaction[];
  attachments?: Attachment[];
  reply_to_id?: string | null;
  reply_to?: ReplyRef | null;
  link_preview?: LinkPreview | null;
  /** Set only on a message that is still on this device: sending, waiting for a connection, or refused. */
  local?: "sending" | "queued" | "failed";
};
type OutboxItem = {
  localId: string; conversation_id: string; body: string; message_type: string;
  product_id?: string; item?: Item; created_at: string;
  /** A voice note or a photograph waiting to be handed over, kept on the device until it is. */
  media?: { id: string; kind: "voice" | "photo" };
  reply_to_id?: string;
};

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
const cairoDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: activeDatePrefs().timezone });
const todayCairo = () => new Date().toLocaleDateString("en-CA", { timeZone: activeDatePrefs().timezone });

/** A voice note plays where it sits, and its own waveform is the seek bar: the bars are the sound
 *  that was recorded, the played part is filled, and a tap anywhere on it moves the playhead. */
function VoiceNote({ id, peaks, durationMs, locale }: { id: string; peaks: number[] | null; durationMs: number | null; locale: Locale }) {
  const ar = locale === "ar";
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const bars = peaks && peaks.length ? peaks : Array.from({ length: 40 }, (_, i) => 0.25 + 0.5 * Math.abs(Math.sin(i * 0.7)));
  const total = Math.max(1, durationMs ?? 0);
  const shown = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) { void el.play(); setPlaying(true); } else { el.pause(); setPlaying(false); }
  };
  const seek = (event: React.MouseEvent<HTMLDivElement>) => {
    const el = audio.current;
    if (!el) return;
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (box.right - event.clientX) / box.width));
    el.currentTime = (el.duration || total / 1000) * (ar ? ratio : 1 - ratio);
    setAt(el.currentTime * 1000);
  };
  return (
    <div className="tw-voice" data-testid="tawasul-voice">
      <button type="button" className="tw-voice-play" onClick={toggle} aria-label={playing ? t(locale, "chat_pause") : t(locale, "chat_play")}>
        {playing
          ? <svg viewBox="0 0 24 24" aria-hidden><path d="M8 5v14M16 5v14" /></svg>
          : <svg viewBox="0 0 24 24" aria-hidden><path d="M7 4l13 8-13 8z" /></svg>}
      </button>
      <div className="tw-wave" onClick={seek} role="slider" aria-label={t(locale, "chat_voice")} aria-valuemin={0} aria-valuemax={Math.round(total / 1000)} aria-valuenow={Math.round(at / 1000)} tabIndex={0}>
        {bars.map((peak, i) => {
          const done = (i + 1) / bars.length <= at / total;
          return <span key={i} className={done ? "tw-bar tw-bar-on" : "tw-bar"} style={{ height: `${Math.max(12, Math.round(peak * 100))}%` }} />;
        })}
      </div>
      <span className="tw-voice-time">{shown(playing || at ? at : total)}</span>
      <audio ref={audio} src={`/api/tawasul/media?id=${id}`} preload="metadata"
             onTimeUpdate={(e) => setAt(e.currentTarget.currentTime * 1000)}
             onEnded={() => { setPlaying(false); setAt(0); }} />
    </div>
  );
}

/** The sticker packs, by id, in the order the sheet shows them. Faces first, then the counter: what
    is on a pharmacy shelf, what is in a clinic, and what is written on the prescription. */
const packIds = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}-${i + 1}`);
const STICKER_PACKS: { id: string; name_ar: string; name_en: string; ids: string[] }[] = [
  { id: "reactions", name_ar: "وشوش", name_en: "Faces", ids: packIds("p1", 6) },
  { id: "pharmacy", name_ar: "صيدلية", name_en: "Pharmacy", ids: packIds("p2", 6) },
  { id: "medicines", name_ar: "أدوية", name_en: "Medicines", ids: packIds("p3", 12) },
  { id: "clinic", name_ar: "عيادة", name_en: "Clinic", ids: packIds("p4", 12) },
  { id: "prescription", name_ar: "روشتة", name_en: "Prescription", ids: packIds("p5", 9) },
];

/** The sticker sheet: it slides up over the composer, keeps the conversation visible above it, and
    stays open after a tap so several stickers can be sent without reopening it. */
function StickerSheet({ locale, recent, onPick, onClose }: {
  locale: Locale; recent: string[]; onPick: (id: string) => void; onClose: () => void;
}) {
  const ar = locale === "ar";
  const [pack, setPack] = useState<string>("reactions");
  const tabs = useRef<HTMLDivElement>(null);
  const ids = STICKER_PACKS.find((p) => p.id === pack)?.ids ?? STICKER_PACKS[0].ids;
  // The chosen pack is brought to the middle of the tab row: on a phone the row can be wider than
  // the screen, and a tab selected by a tap should not be left half outside it.
  useEffect(() => {
    const box = tabs.current;
    const el = box?.querySelector<HTMLElement>(`[data-testid="sticker-tab-${pack}"]`);
    if (box && el) el.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [pack]);
  return (
    <div className="tw-sticker-sheet" data-testid="tawasul-sticker-sheet">
      <div className="tw-sticker-head">
        <div className="tw-sticker-tabs" role="tablist" aria-label={t(locale, "chat_sticker")} ref={tabs}>
          <button type="button" role="tab" aria-selected={pack === "recent"} className={pack === "recent" ? "on" : ""}
                  onClick={() => setPack("recent")} data-testid="sticker-tab-recent">
            {t(locale, "chat_stickers_recent")}
          </button>
          {STICKER_PACKS.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={pack === p.id} className={pack === p.id ? "on" : ""}
                    onClick={() => setPack(p.id)} data-testid={`sticker-tab-${p.id}`}>
              {ar ? p.name_ar : p.name_en}
            </button>
          ))}
        </div>
        <button type="button" className="tw-sticker-x" onClick={onClose} aria-label={t(locale, "chat_reply_cancel")}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <div className="tw-sticker-grid" role="list">
        {(pack === "recent" ? recent : ids).map((id) => (
          <button key={id} type="button" role="listitem" className="tw-sticker-cell" onClick={() => onPick(id)}
                  aria-label={`${t(locale, "chat_sticker")} ${id}`} data-testid={`sticker-${id}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/stickers/${id}.svg`} alt="" draggable={false} />
          </button>
        ))}
        {pack === "recent" && recent.length === 0 ? <p className="tw-sticker-empty">{ar ? "لسه مبعتش ملصقات" : "No stickers yet"}</p> : null}
      </div>
      <p className="tw-sticker-credit">{t(locale, "chat_stickers_credit")}</p>
    </div>
  );
}

/** A line that carries nothing but emoji reads larger, the way it does in the messenger he compares
    to; one that carries words keeps the reading size. */
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\uFE0F|\u200D|\s)+$/u;
function isEmojiOnly(body: string) {
  const t = (body ?? "").trim();
  return t.length > 0 && t.length <= 40 && EMOJI_ONLY.test(t);
}

/** The pictures and the voice notes in one message, kept apart so each can be laid out for what it
    is: a picture fills the message, a voice note sits in a row of its own. */
function photosOf(m: { attachments?: { id: string; mime?: string | null; width?: number | null; height?: number | null }[] }) {
  return (m.attachments ?? []).filter((a) => a.mime?.startsWith("image/"));
}
function voicesOf(m: { attachments?: { id: string; mime?: string | null; peaks?: number[] | null; duration_ms?: number | null }[] }) {
  return (m.attachments ?? []).filter((a) => !a.mime?.startsWith("image/"));
}

function PhotoNote({ id, width, height, locale }: { id: string; width: number | null; height: number | null; locale: Locale }) {
  const [open, setOpen] = useState(false);
  const ratio = width && height ? width / height : 4 / 3;
  return (
    <>
      <button type="button" className="tw-photo" onClick={() => setOpen(true)} aria-label={t(locale, "chat_photo")}
              style={{ aspectRatio: `${ratio}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/tawasul/media?id=${id}`} alt={t(locale, "chat_photo")} loading="lazy" />
      </button>
      {open ? (
        <div className="tw-lightbox" onMouseDown={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={t(locale, "chat_photo")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/tawasul/media?id=${id}`} alt={t(locale, "chat_photo")} />
        </div>
      ) : null}
    </>
  );
}

/** A link is shown as the page describes itself, and only when the page answered with something
 *  worth showing; otherwise it stays a plain link inside the sentence. */
function LinkCard({ preview }: { preview: LinkPreview }) {
  return (
    <a className="tw-link" href={preview.url} target="_blank" rel="noreferrer noopener">
      {preview.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : null}
      <span className="tw-link-text">
        <b>{preview.title ?? preview.url}</b>
        {preview.description ? <span>{preview.description}</span> : null}
        <i>{preview.site}</i>
      </span>
    </a>
  );
}

/** The matched word is marked, not the whole line: a search answers with the reason it hit. */
function highlight(text: string, term: string) {
  if (!term) return text;
  const parts = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return parts.map((part, i) =>
    part.toLowerCase() === term.toLowerCase() ? <mark key={i} className="tw-mark">{part}</mark> : part);
}

export function TawasulApp({ locale, meId, meName }: { locale: Locale; meId: string; meName: string }) {
  const ar = locale === "ar";
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [listError, setListError] = useState("");
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  // The search is an icon beside the add mark, not a permanent field: the field appears under the
  // header only when the shop asks for it, and the list keeps its height the rest of the time.
  const [searchOpen, setSearchOpen] = useState(false);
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
  /** The message the next one answers, and the one a thumb is holding down. */
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [acting, setActing] = useState<Msg | null>(null);
  const [typing, setTyping] = useState<{ user_id: string; name: string }[]>([]);
  const [atBottom, setAtBottom] = useState(true);
  const [recording, setRecording] = useState(false);
  const [recordMs, setRecordMs] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [plus, setPlus] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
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

  /** The request in flight for the current search term, so a slower answer to an older word can
   *  never land on top of the answer to the word the shop is typing now. */
  const searchAbort = useRef<AbortController | null>(null);
  const loadConversations = useCallback(async (term = "") => {
    try {
      const url = `/api/tawasul/conversations${term ? `?q=${encodeURIComponent(term)}` : ""}`;
      const r = await fetch(url, { cache: "no-store", signal: searchAbort.current?.signal });
      if (!r.ok) {
        setListError(ar ? "تعذر تحميل المحادثات. تحقق من الاتصال والصلاحيات ثم أعد المحاولة." : "Chats could not be loaded. Check your connection and permissions, then retry.");
        return;
      }
      const data = await r.json();
      if (!Array.isArray(data.conversations)) throw new Error("invalid_conversation_response");
      setConversations(data.conversations);
      setArchivedCount(Number(data.archived_count ?? 0));
      setListError("");
    } catch (err) {
      // A cancelled request is not a failure: it was replaced by the shop typing one more letter.
      if ((err as { name?: string })?.name === "AbortError") return;
      setListError(ar ? "تعذر الاتصال بخدمة المحادثات. أعد المحاولة." : "Could not reach chat service. Please retry.");
    }
  }, [ar]);

  // Typing in the search box asks the server after a beat: a search that only looked at the loaded
  // page would miss the line inside a chat, which is the one the shop is usually after.
  useEffect(() => {
    const id = window.setTimeout(() => {
      // One request in flight: the older one is dropped, so a slow answer to a shorter word cannot
      // land on top of the answer to the word the shop is typing now.
      searchAbort.current?.abort();
      searchAbort.current = new AbortController();
      void loadConversations(search.trim());
    }, 180);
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
      if (!r.ok) {
        setError(ar ? "تعذر تحميل الرسائل. أعد المحاولة." : "Messages could not be loaded. Please retry.");
        return;
      }
      const data = await r.json();
      const rows: Msg[] = Array.isArray(data.messages) ? data.messages : [];
      setTyping(Array.isArray(data.typing) ? data.typing : []);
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
  }, [loadConversations, ar]);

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
          reply_to_id: payload.reply_to_id ?? null,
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
      reply_to_id: payload.reply_to_id ?? null,
      reply_to: payload.reply_to_id
        ? (() => { const q = messages.find((m) => m.id === payload.reply_to_id); return q
            ? { id: q.id, body: q.body, message_type: q.message_type, sender_name: q.sender_id === meId ? meName : q.sender_name } : null; })()
        : null,
    };
    setMessages((old) => [...old, local]);
    await deliver({ ...payload, localId: local.id, created_at: local.created_at });
  }, [deliver, meId, meName]);

  const send = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || !activeId || busy) return;
    setDraft(""); setError(""); setBusy(true);
    const answered = replyTo;
    try {
      await push({ conversation_id: activeId, body, message_type: urgent ? "announcement" : "text", reply_to_id: answered?.id });
      setUrgent(false); setReplyTo(null); heartbeat(true);
    } finally { setBusy(false); }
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

  /** One heartbeat every few seconds while someone types, and one that takes it back when they
   *  stop or send. The server expires it on its own, so nothing stale is ever left on the screen. */
  const typingSent = useRef(0);
  const heartbeat = useCallback((stop = false) => {
    if (!activeId) return;
    const now = Date.now();
    if (!stop && now - typingSent.current < 3000) return;
    typingSent.current = stop ? 0 : now;
    void fetch("/api/tawasul/typing", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversation_id: activeId, stop }),
    }).catch(() => {});
  }, [activeId]);

  /** A photograph leaves the phone at the size a chat needs, not the size the camera made it: the
   *  long side is capped and it is re-encoded once, so a 6 MB picture arrives as a few hundred KB. */
  const shrink = (file: File): Promise<{ data: string; width: number; height: number }> =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) { URL.revokeObjectURL(url); reject(new Error("canvas")); return; }
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve({ data: canvas.toDataURL("image/jpeg", 0.82), width: w, height: h });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
      img.src = url;
    });

  const uploadMedia = useCallback(async (payload: Record<string, unknown>) => {
    const r = await fetch("/api/tawasul/media", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversation_id: activeId, ...payload }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error ?? "upload_failed");
    return data.id as string;
  }, [activeId]);

  /** A photograph or a voice note is sent as itself: the bytes go up first, then the message that
   *  carries them, so a message is never on screen without the thing it is showing. */
  const sendMedia = useCallback(async (
    kind: "photo" | "voice",
    payload: { data: string; mime: string; duration_ms?: number; peaks?: number[]; width?: number; height?: number; name?: string },
  ) => {
    if (!activeId) return;
    if (!navigator.onLine) { setError(t(locale, "chat_need_online")); return; }
    setUploading(true); setError("");
    try {
      const attachmentId = await uploadMedia({ kind, ...payload });
      const r = await fetch("/api/tawasul/messages", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conversation_id: activeId, body: payload.name ?? "", message_type: kind,
          attachment_id: attachmentId, reply_to_id: replyTo?.id ?? null,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.error ?? "send_failed");
      setMessages((old) => [...old, data.message]);
      lastTs.current = data.message.created_at;
      setReplyTo(null);
      void loadConversations();
    } catch { setError(t(locale, kind === "photo" ? "chat_err_photo" : "chat_err_voice")); }
    finally { setUploading(false); }
  }, [activeId, loadConversations, locale, replyTo, uploadMedia]);

  /** A sticker is sent the moment it is tapped and the sheet stays open for the next one; the
      stickers a person actually uses come first next time. */
  const [stickerSheet, setStickerSheet] = useState(false);
  const [recentStickers, setRecentStickers] = useState<string[]>([]);
  useEffect(() => {
    try { setRecentStickers(JSON.parse(localStorage.getItem("pharma-stickers") ?? "[]").slice(0, 12)); } catch { setRecentStickers([]); }
  }, []);
  const sendSticker = useCallback(async (id: string) => {
    if (!activeId) return;
    if (!navigator.onLine) { setError(t(locale, "chat_need_online")); return; }
    setRecentStickers((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 12);
      try { localStorage.setItem("pharma-stickers", JSON.stringify(next)); } catch { /* a full quota only costs the row */ }
      return next;
    });
    try {
      const r = await fetch("/api/tawasul/messages", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversation_id: activeId, body: id, message_type: "sticker", reply_to_id: replyTo?.id ?? null }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.error ?? "send_failed");
      setMessages((old) => [...old, data.message]);
      lastTs.current = data.message.created_at;
      setReplyTo(null);
      void loadConversations();
    } catch { setError(t(locale, "chat_err_photo")); }
  }, [activeId, loadConversations, locale, replyTo]);

  /** Several pictures picked at once are one message with one block of pictures, which is what the
      thread lays out as a set; picking them one after another still sends one message each. */
  const pickPhotos = async (files: FileList | null | undefined) => {
    const list = Array.from(files ?? []).slice(0, 10);
    if (!list.length) return;
    setPlus(false);
    if (!activeId) return;
    if (!navigator.onLine) { setError(t(locale, "chat_need_online")); return; }
    setUploading(true); setError("");
    try {
      const shots = await Promise.all(list.map(async (file) => {
        const shot = await shrink(file);
        return { data: shot.data, mime: "image/jpeg", width: shot.width, height: shot.height, name: file.name };
      }));
      const ids: string[] = [];
      for (const shot of shots) ids.push(await uploadMedia({ kind: "photo", ...shot }));
      const r = await fetch("/api/tawasul/messages", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conversation_id: activeId, body: list.length === 1 ? list[0].name : "", message_type: "photo",
          attachment_ids: ids, reply_to_id: replyTo?.id ?? null,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.error ?? "send_failed");
      setMessages((old) => [...old, data.message]);
      lastTs.current = data.message.created_at;
      setReplyTo(null);
      void loadConversations();
    } catch { setError(t(locale, "chat_err_photo")); }
    finally { setUploading(false); }
  };

  // ---- voice notes ----------------------------------------------------------------
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const recTimer = useRef<number | null>(null);
  const recStarted = useRef(0);

  /** Stopping is asynchronous: the recorder hands over its last chunk after stop() returns, so the
   *  clip is assembled in the recorder's own stop handler, never in the line that asks it to stop. */
  const stopRecording = useCallback((keep: boolean) => {
    const rec = recorder.current;
    if (recTimer.current) { window.clearInterval(recTimer.current); recTimer.current = null; }
    setRecording(false);
    setRecordMs(0);
    if (!rec) return;
    recorder.current = null;
    const duration = Date.now() - recStarted.current;
    rec.onstop = () => {
      rec.stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
      chunks.current = [];
      if (!keep || blob.size < 400 || duration < 400) return;
      void (async () => {
        const asDataUrl = () => new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result ?? ""));
          reader.readAsDataURL(blob);
        });
        let peaks: number[] | undefined;
        try {
          const buf = await blob.arrayBuffer();
          const AudioCtx = window.AudioContext ?? (window as any).webkitAudioContext;
          const ctx = new AudioCtx();
          const audio = await ctx.decodeAudioData(buf.slice(0));
          const data = audio.getChannelData(0);
          const bars = 48;
          const step = Math.max(1, Math.floor(data.length / bars));
          const found: number[] = [];
          for (let i = 0; i < bars; i++) {
            let peak = 0;
            for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 16) peak = Math.max(peak, Math.abs(data[j]));
            found.push(Number(peak.toFixed(3)));
          }
          peaks = found;
          void ctx.close();
        } catch { peaks = undefined; }
        const url = await asDataUrl();
        await sendMedia("voice", { data: url, mime: blob.type || "audio/webm", duration_ms: duration, peaks, name: "voice.webm" });
      })();
    };
    try { rec.stop(); } catch { rec.stream.getTracks().forEach((track) => track.stop()); }
  }, [sendMedia]);

  const startRecording = async () => {
    if (recording) { stopRecording(true); return; }
    if (!activeId || !navigator.onLine) { setError(t(locale, "chat_need_online")); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      rec.onstop = () => stream.getTracks().forEach((tr) => tr.stop());
      recorder.current = rec;
      recStarted.current = Date.now();
      rec.start();
      setRecording(true); setRecordMs(0);
      recTimer.current = window.setInterval(() => setRecordMs(Date.now() - recStarted.current), 100);
    } catch { setError(t(locale, "chat_mic_denied")); }
  };

  const react = async (message: Msg, emoji: string) => {
    setActing(null);
    try {
      const r = await fetch("/api/tawasul/reactions", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ message_id: message.id, emoji }),
      });
      if (!r.ok) return;
      const data = await r.json();
      setMessages((old) => old.map((m) => (m.id === message.id ? { ...m, reactions: data.reactions ?? [] } : m)));
    } catch {}
  };

  const remove = async (message: Msg) => {
    setActing(null);
    setMessages((old) => old.filter((m) => m.id !== message.id));
    try {
      await fetch("/api/tawasul/messages", {
        method: "DELETE", headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: message.id }),
      });
      void loadConversations();
    } catch {}
  };

  const copyText = async (message: Msg) => {
    setActing(null);
    try { await navigator.clipboard.writeText(message.body); } catch {}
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

  const clock = (iso: string) => new Date(iso).toLocaleTimeString(ar ? "ar-EG-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: activeDatePrefs().timezone });
  const dayLabel = (iso: string) => {
    const day = cairoDay(iso);
    if (day === todayCairo()) return t(locale, "chat_today");
    const y = new Date(Date.now() - 86400000).toLocaleDateString("en-CA", { timeZone: activeDatePrefs().timezone });
    if (day === y) return t(locale, "chat_yesterday");
    return new Date(iso).toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short", timeZone: activeDatePrefs().timezone });
  };
  const listStamp = (iso: string | null) => {
    if (!iso) return "";
    const day = cairoDay(iso);
    if (day === todayCairo()) return clock(iso);
    const y = new Date(Date.now() - 86400000).toLocaleDateString("en-CA", { timeZone: activeDatePrefs().timezone });
    if (day === y) return t(locale, "chat_yesterday");
    return new Date(iso).toLocaleDateString(ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short", timeZone: activeDatePrefs().timezone });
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

  // On a phone an open conversation takes the screen: its own header at the top, the messages
  // filling it, the composer at the bottom, and the shop's chrome behind it while it is open.
  useEffect(() => {
    document.body.classList.toggle("chat-focus", thread);
    return () => document.body.classList.remove("chat-focus");
  }, [thread]);

  return (
    <div className={thread ? "tw-app tw-thread-open" : "tw-app"} dir={ar ? "rtl" : "ltr"} data-testid="tawasul-app">
      {/* One row, as he asked: the phone mark with the name and what the screen is for at one end,
          and the way to start a new conversation at the other. */}
      <header className="tw-head">
        <div className="tw-head-id">
          <IphoneMark size={38} label={t(locale, "chat_title")} />
          <div className="tw-head-text">
            <h1>{t(locale, "chat_title")}</h1>
            <p>{t(locale, "chat_subtitle")}</p>
          </div>
        </div>
        <span className="tw-live" title={t(locale, "chat_updates")}>
          <span className={online ? "tw-dot" : "tw-dot tw-dot-off"} aria-hidden />
          {queued ? <b className="tw-queued">{queued}</b> : null}
        </span>
        <div className="tw-tools">
          <button type="button" className={searchOpen ? "tw-new tw-new-ghost tw-on" : "tw-new tw-new-ghost"}
                  data-testid="tawasul-search-toggle"
                  aria-expanded={searchOpen} aria-controls="tawasul-search-panel"
                  onClick={() => { setSearchOpen((v) => !v); if (searchOpen) setSearch(""); }}
                  aria-label={t(locale, "chat_search")} title={t(locale, "chat_search")}>
            <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></svg>
          </button>
          <button type="button" className="tw-new tw-new-head" data-testid="tawasul-add"
                  onClick={() => { setNewMode("direct"); setSelected([]); setSearch(""); setError(""); }}
                  aria-label={t(locale, "chat_new")} title={t(locale, "chat_new")}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
      </header>

      <div className="tw-body">
        <aside className={`tw-list ${thread ? "tw-hide-phone" : ""}`} aria-label={t(locale, "chat_back")}>
          {searchOpen ? (
            <div className="tw-search tw-search-top" id="tawasul-search-panel" data-testid="tawasul-search-panel">
              <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6" /></svg>
              <input value={search} onChange={(e) => setSearch(e.target.value)} autoFocus
                     placeholder={t(locale, "chat_search")} aria-label={t(locale, "chat_search")}
                     data-testid="tawasul-search-input" />
              <button type="button" className="tw-search-x" onClick={() => { setSearch(""); setSearchOpen(false); }}
                      aria-label={t(locale, "close")} title={t(locale, "close")}>
                <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
          ) : null}
          {searchOpen && search.trim() ? (
            <p className="tw-hits" data-testid="tawasul-search-hits">
              {ar ? `${visible.length} محادثة فيها «${search.trim()}»` : `${visible.length} chats with «${search.trim()}»`}
            </p>
          ) : null}
          <div className="tw-filters">
            <div className="tw-chips" role="tablist">
            {(["all", "unread", "groups", "fav"] as const).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={filter === key}
                      className={filter === key ? "tw-chip tw-chip-on" : "tw-chip"}
                      onClick={() => setFilter(key)} data-testid={`tawasul-filter-${key}`}>
                {t(locale, key === "all" ? "chat_filter_all" : key === "unread" ? "chat_filter_unread"
                  : key === "groups" ? "chat_filter_groups" : "chat_filter_fav")}
                {key === "unread" && unreadTotal ? <b className="tw-chip-n">{unreadTotal}</b> : null}
              </button>
            ))}
            </div>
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
              const kindWord = c.last_message_type === "sticker" ? t(locale, "chat_type_sticker")
                : c.last_message_type === "photo" ? t(locale, "chat_type_photo")
                : c.last_message_type === "voice" ? t(locale, "chat_type_voice")
                : c.last_message_type === "file" ? t(locale, "chat_type_file")
                : c.last_message_type === "location" ? t(locale, "chat_type_location")
                : c.last_message_type === "product" ? t(locale, "chat_item")
                : null;
              // A voice note or a photo has no words of its own, and the stored name behind it
              // ("voice.webm") is not something a person reads. The kind is the whole line.
              const preview = kindWord ? kindWord : (c.last_message || sub(c));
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
                    <PersonMark name={title(c)} role={c.kind === "group" ? undefined : c.participants?.find((p) => p.id !== meId)?.role}
                                avatarUrl={c.kind === "group" ? null : c.participants?.find((p) => p.id !== meId)?.avatar_url}
                                group={c.kind === "group"} />
                    <span className="tw-convo-text">
                      <span className="tw-convo-top">
                        <b>{title(c)}{c.pinned_at ? <i className="tw-pinned" aria-label={t(locale, "chat_pin")}>📌</i> : null}</b>
                        <span className="tw-stamp">{listStamp(c.last_message_at)}</span>
                      </span>
                      <span className="tw-convo-bottom">
                        <span className="tw-preview">
                          {/* The tick belongs to the line it describes, the way the reference apps
                              read: seen before the words, not floating in a corner of its own. */}
                          {c.match && search.trim()
                            ? <><b className="tw-match-who">{c.match.sender_name.split(" ")[0]}: </b>{highlight(c.match.body, search.trim())}</>
                            : <>{mine && c.last_message_at
                                ? <span className="tw-tick-inline" aria-label={t(locale, "chat_sent")}>✓✓</span>
                                : null}{prefix}{preview}</>}
                        </span>
                        {c.unread_count > 0 ? <span className="tw-unread">{c.unread_count}</span> : null}
                      </span>
                    </span>
                  </button>
                </div>
              );
            })}
            {!visible.length ? (
              <div className="tw-empty-list" data-testid="tawasul-empty-list">
                <IphoneMark size={40} />
                <p className="tw-empty-title">{listError || t(locale, "chat_empty_list")}</p>
                <p className="tw-empty-hint">{listError
                  ? (ar ? "لم يتم حذف أي محادثة. يمكنك إعادة المحاولة الآن." : "No conversations were deleted. You can retry now.")
                  : t(locale, "chat_empty_list_hint")}</p>
                {listError ? (
                  <button type="button" className="tw-primary" onClick={() => void loadConversations(search.trim())}>
                    {ar ? "إعادة المحاولة" : "Retry"}
                  </button>
                ) : (
                  <button type="button" className="tw-primary" onClick={() => {
                    setNewMode("direct"); setSelected([]); setSearch(""); setError("");
                  }}>
                    {t(locale, "chat_new")}
                  </button>
                )}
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
                <PersonMark name={title(active)} group={active.kind === "group"}
                            role={active.kind === "group" ? undefined : active.participants?.find((p) => p.id !== meId)?.role}
                            avatarUrl={active.kind === "group" ? null : active.participants?.find((p) => p.id !== meId)?.avatar_url} />
                <div className="tw-thread-title">
                  <h2>{title(active)}</h2>
                  <p>{sub(active)}</p>
                </div>
              </div>
              <div className="tw-messages" data-testid="tawasul-messages"
                   onScroll={(e) => {
                     const el = e.currentTarget;
                     setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
                   }}>
                {thisThread.map((m, i) => {
                  const mine = m.sender_id === meId;
                  const newDay = i === 0 || cairoDay(thisThread[i - 1].created_at) !== cairoDay(m.created_at);
                  const read = m.receipts?.some((r) => r.read_at);
                  // A run of lines from one person reads as one block: the tail belongs to the last
                  // line of the run, and the corner squares off inside it.
                  const next = thisThread[i + 1];
                  const tail = !next || next.sender_id !== m.sender_id || cairoDay(next.created_at) !== cairoDay(m.created_at);
                  /* Stickers sent one after another are one message on the screen, the way he asked:
                     a two-up block that is smaller than a sticker on its own. The run is decided here,
                     by sender, kind and day, and only its head draws anything. */
                  const sameStickerRun = (a?: Msg, b?: Msg) =>
                    !!a && !!b && a.message_type === "sticker" && b.message_type === "sticker"
                    && a.sender_id === b.sender_id && cairoDay(a.created_at) === cairoDay(b.created_at);
                  const stickerRun = m.message_type === "sticker" && !sameStickerRun(thisThread[i - 1], m)
                    ? (() => {
                        const ids: string[] = [];
                        let j = i;
                        while (j < thisThread.length && sameStickerRun(thisThread[j], m)) { ids.push(thisThread[j].body); j++; }
                        return { ids, last: thisThread[j - 1] ?? m };
                      })()
                    : null;
                  if (m.message_type === "sticker" && !stickerRun) return null;
                  return (
                    <div key={m.id} className="tw-msg-wrap">
                      {newDay ? <div className="tw-day">{dayLabel(m.created_at)}</div> : null}
                      <div className={`${mine ? "tw-msg tw-msg-mine" : "tw-msg"}${tail ? (mine ? " tw-tail tw-tail-mine" : " tw-tail") : " tw-msg-mid"}${m.message_type === "announcement" ? " tw-msg-notice" : ""}${((photosOf(m).length && !m.body && !m.link_preview && m.message_type !== "product") || m.message_type === "sticker") ? " tw-msg-photo" : ""}`}
                           data-testid={`tawasul-msg-${m.message_type}`}
                           onContextMenu={(e) => { e.preventDefault(); setActing(m); }}
                           onTouchStart={(e) => {
                             const el = e.currentTarget as any;
                             el._sx = e.touches[0].clientX; el._sy = e.touches[0].clientY;
                             el._hold = window.setTimeout(() => { el._hold = null; setActing(m); }, 460);
                           }}
                           onTouchMove={(e) => {
                             const el = e.currentTarget as any;
                             if (el._sx == null) return;
                             const dx = e.touches[0].clientX - el._sx;
                             const dy = Math.abs(e.touches[0].clientY - (el._sy ?? 0));
                             if (el._hold && (Math.abs(dx) > 14 || dy > 14)) { window.clearTimeout(el._hold); el._hold = null; }
                             if (dx > 48 && dy < 32 && !replyTo) { el._replied = true; setReplyTo(m); }
                           }}
                           onTouchEnd={(e) => {
                             const el = e.currentTarget as any;
                             if (el._hold) { window.clearTimeout(el._hold); el._hold = null; }
                           }}
                           onPointerDown={(e) => {
                             if (e.pointerType === "touch") return;
                             const el = e.currentTarget as any;
                             el._holdP = window.setTimeout(() => { el._holdP = null; setActing(m); }, 460);
                           }}
                           onPointerUp={(e) => {
                             const el = e.currentTarget as any;
                             if (el._holdP) { window.clearTimeout(el._holdP); el._holdP = null; }
                           }}
                           onPointerLeave={(e) => {
                             const el = e.currentTarget as any;
                             if (el._holdP) { window.clearTimeout(el._holdP); el._holdP = null; }
                           }}>
                        {m.message_type === "announcement" ? <p className="tw-notice">{ar ? "تعليمات وتحديثات" : "Instruction / update"}</p> : null}
                        {/* His order: the name is at the top of the screen and nowhere else in a
                            one-to-one chat. In a group it appears once, where the speaker changes. */}
                        {!mine && active.kind === "group" && thisThread[i - 1]?.sender_id !== m.sender_id
                          ? <p className="tw-sender">{m.sender_name}</p> : null}
                        {m.reply_to ? (
                          <blockquote className="tw-quote">
                            <b>{m.reply_to.sender_name}</b>
                            <span>{m.reply_to.deleted ? t(locale, "chat_deleted_message")
                              : m.reply_to.message_type === "voice" ? t(locale, "chat_voice")
                              : m.reply_to.message_type === "photo" ? t(locale, "chat_photo")
                              : m.reply_to.body}</span>
                          </blockquote>
                        ) : null}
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
                        {m.message_type === "sticker" ? (
                          stickerRun && stickerRun.ids.length > 1 ? (
                            <div className="tw-sticker-block" data-count={Math.min(stickerRun.ids.length, 4)}>
                              {stickerRun.ids.slice(0, 4).map((id, idx) => (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img key={`${id}-${idx}`} className="tw-sticker tw-sticker-tile" src={`/stickers/${id}.svg`}
                                     alt={t(locale, "chat_sticker")} draggable={false} />
                              ))}
                              {stickerRun.ids.length > 4 ? <span className="tw-sticker-more" aria-hidden>+{stickerRun.ids.length - 4}</span> : null}
                            </div>
                          ) : (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img className="tw-sticker" src={`/stickers/${m.body}.svg`} alt={t(locale, "chat_sticker")} draggable={false} />
                          )
                        ) : null}
                        {photosOf(m).length ? (
                          /* His order: a picture is the message. No bubble, no frame, no padding -
                             one picture at its own shape, several as one tight block, and the
                             count only when the block is collapsed behind a +N. */
                          <div className={`tw-photo-set${photosOf(m).length === 1 ? " tw-photo-single" : ""}`}
                               data-count={Math.min(photosOf(m).length, 4)}>
                            {photosOf(m).slice(0, 4).map((a, idx) => (
                              <div key={a.id} className="tw-photo-cell">
                                <PhotoNote id={a.id} width={a.width ?? null} height={a.height ?? null} locale={locale} />
                                {idx === 3 && photosOf(m).length > 4
                                  ? <span className="tw-photo-more" aria-hidden>+{photosOf(m).length - 4}</span> : null}
                              </div>
                            ))}
                          </div>
                        ) : null}
                        {voicesOf(m).map((a) => (
                          <VoiceNote key={a.id} id={a.id} peaks={a.peaks ?? null} durationMs={a.duration_ms ?? null} locale={locale} />
                        ))}
                        {m.body && m.message_type !== "product" && m.message_type !== "voice" && m.message_type !== "photo" && m.message_type !== "sticker"
                          ? <p className={`tw-text${isEmojiOnly(m.body) ? " tw-emoji-only" : ""}`}>{m.body}</p> : null}
                        {m.link_preview ? <LinkCard preview={m.link_preview} /> : null}
                        {(m.reactions ?? []).length ? (
                          <div className="tw-reactions">
                            {Object.entries((m.reactions ?? []).reduce<Record<string, Reaction[]>>((acc, r) => {
                              (acc[r.emoji] ??= []).push(r); return acc;
                            }, {})).map(([emoji, list]) => (
                              <button key={emoji} type="button" className={list.some((r) => r.user_id === meId) ? "tw-reaction tw-reaction-on" : "tw-reaction"}
                                      onClick={() => void react(m, emoji)} title={list.map((r) => r.name).join("، ")}>
                                <span>{emoji}</span>{list.length > 1 ? <b>{list.length}</b> : null}
                              </button>
                            ))}
                          </div>
                        ) : null}
                        <div className="tw-meta">
                          <span>{clock(stickerRun && stickerRun.ids.length > 1 ? stickerRun.last.created_at : m.created_at)}</span>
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
                {typing.length ? (
                  <div className="tw-typing" aria-live="polite">
                    <span className="tw-dots" aria-hidden><i /><i /><i /></span>
                    {typing.length === 1 ? `${typing[0].name.split(" ")[0]} ${t(locale, "chat_typing")}` : `${typing.length} ${t(locale, "chat_typing")}`}
                  </div>
                ) : null}
                <div ref={bottom} />
                {!atBottom ? (
                  <button type="button" className="tw-jump" onClick={() => bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" })}
                          aria-label={t(locale, "chat_jump_latest")} title={t(locale, "chat_jump_latest")}>
                    <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M6 13l6 6 6-6" /></svg>
                  </button>
                ) : null}
              </div>
              {replyTo ? (
                <div className="tw-reply-bar" data-testid="tawasul-reply-bar">
                  <span className="tw-reply-text">
                    <b>{replyTo.sender_id === meId ? t(locale, "chat_you") : replyTo.sender_name}</b>
                    <i>{replyTo.message_type === "voice" ? t(locale, "chat_voice")
                      : replyTo.message_type === "photo" ? t(locale, "chat_photo") : replyTo.body}</i>
                  </span>
                  <button type="button" className="tw-reply-x" onClick={() => setReplyTo(null)} aria-label={t(locale, "chat_reply_cancel")}>
                    <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
              ) : null}
              {recording ? (
                <div className="tw-composer tw-rec" data-testid="tawasul-recording">
                  <span className="tw-rec-dot" aria-hidden />
                  <span className="tw-rec-time">{`${Math.floor(recordMs / 60000)}:${String(Math.floor((recordMs % 60000) / 1000)).padStart(2, "0")}`}</span>
                  <span className="tw-rec-hint">{t(locale, "chat_recording")}</span>
                  <button type="button" className="tw-rec-x" onClick={() => stopRecording(false)} aria-label={t(locale, "chat_reply_cancel")}>
                    <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                  <button type="button" className="tw-send" onClick={() => stopRecording(true)} aria-label={t(locale, "chat_send")}>
                    <svg viewBox="0 0 24 24" aria-hidden><path d="m21 3-9 18-3-7-7-3z" /><path d="M21 3 9 14" /></svg>
                  </button>
                </div>
              ) : (
                <>
                {stickerSheet ? (
                  <StickerSheet locale={locale} recent={recentStickers} onPick={(id) => void sendSticker(id)}
                                onClose={() => setStickerSheet(false)} />
                ) : null}
                <form className="tw-composer" onSubmit={send}>
                  <button type="button" className={plus ? "tw-attach tw-attach-on" : "tw-attach"} onClick={() => { setPlus((v) => !v); setStickerSheet(false); }}
                          aria-expanded={plus} aria-label={t(locale, "chat_more")} data-testid="tawasul-plus">
                    <svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
                  </button>
                  <button type="button" className={stickerSheet ? "tw-attach tw-attach-on" : "tw-attach"}
                          onClick={() => { setStickerSheet((v) => !v); setPlus(false); }}
                          aria-expanded={stickerSheet} aria-label={t(locale, "chat_sticker")} data-testid="tawasul-stickers">
                    <svg viewBox="0 0 24 24" aria-hidden><path d="M4 8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v5l-7 7H8a4 4 0 0 1-4-4z" /><path d="M20 13h-4a3 3 0 0 0-3 3v4" /></svg>
                  </button>
                  <button type="button" className="tw-mic" onClick={() => void startRecording()}
                          aria-label={t(locale, "chat_record")} data-testid="tawasul-mic">
                    <svg viewBox="0 0 24 24" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
                  </button>
                  <textarea value={draft} onChange={(e) => { setDraft(e.target.value); heartbeat(); }} rows={1} maxLength={4000}
                            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                            placeholder={t(locale, "chat_placeholder")} aria-label={t(locale, "chat_placeholder")} className="tw-input" />
                  <button type="submit" className="tw-send" disabled={!draft.trim() || busy} aria-label={t(locale, "chat_send")}>
                    <svg viewBox="0 0 24 24" aria-hidden><path d="m21 3-9 18-3-7-7-3z" /><path d="M21 3 9 14" /></svg>
                  </button>
                </form>
                </>
              )}
              {uploading ? <p className="tw-uploading">{t(locale, "chat_uploading")}</p> : null}
              {plus ? (
                <div className="tw-plus" data-testid="tawasul-plus-menu">
                  <button type="button" onClick={() => photoInput.current?.click()}>
                    <span className="tw-plus-ico" aria-hidden><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3" /><circle cx="9" cy="10" r="2" /><path d="m5 18 5-5 4 4 2-2 3 3" /></svg></span>
                    {t(locale, "chat_attach_photo")}
                  </button>
                  <button type="button" onClick={() => { setPlus(false); setSharing(true); setItemQuery(""); }}>
                    <span className="tw-plus-ico" aria-hidden><svg viewBox="0 0 24 24"><path d="M4 8l8-4 8 4v8l-8 4-8-4z" /><path d="M4 8l8 4 8-4M12 12v8" /></svg></span>
                    {t(locale, "chat_share_item")}
                  </button>
                  <button type="button" className={urgent ? "tw-plus-on" : ""} onClick={() => { setUrgent((v) => !v); setPlus(false); }} data-testid="tawasul-notice">
                    <span className="tw-plus-ico" aria-hidden><svg viewBox="0 0 24 24"><path d="M4 10v4h4l9 5V5l-9 5z" /><path d="M20 9v6M8 14l1.5 6H12" /></svg></span>
                    {ar ? "تعليمات وتحديثات" : "Instruction / update"}
                  </button>
                </div>
              ) : null}
              <input ref={photoInput} type="file" accept="image/*" multiple hidden
                     onChange={(e) => { void pickPhotos(e.target.files); e.currentTarget.value = ""; }} />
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

      {acting ? (
        <div className="tw-sheet-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setActing(null); }}>
          <div className="tw-actions" role="dialog" aria-modal="true" aria-label={t(locale, "chat_more")}>
            <div className="tw-emoji-row">
              {["👍", "❤️", "😂", "😮", "🙏", "✅"].map((emoji) => (
                <button key={emoji} type="button" onClick={() => void react(acting, emoji)} aria-label={`${t(locale, "chat_react")} ${emoji}`}>
                  {emoji}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => { setReplyTo(acting); setActing(null); }}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M9 7 4 12l5 5" /><path d="M4 12h9a6 6 0 0 1 6 6v1" /></svg>
              {t(locale, "chat_reply")}
            </button>
            {acting.body ? (
              <button type="button" onClick={() => void copyText(acting)}>
                <svg viewBox="0 0 24 24" aria-hidden><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 5H6a2 2 0 0 0-2 2v9" /></svg>
                {t(locale, "chat_copy")}
              </button>
            ) : null}
            {acting.sender_id === meId ? (
              <button type="button" className="tw-action-bad" onClick={() => void remove(acting)}>
                <svg viewBox="0 0 24 24" aria-hidden><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" /></svg>
                {t(locale, "chat_delete")}
              </button>
            ) : null}
            <button type="button" className="tw-action-cancel" onClick={() => setActing(null)}>{ar ? "إلغاء" : "Cancel"}</button>
          </div>
        </div>
      ) : null}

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
              <div className="tw-filters">
                <div className="tw-chips" role="tablist">
                {(["direct", "group"] as const).map((kind) => (
                  <button key={kind} type="button" role="tab" aria-selected={newMode === kind} data-testid={`tawasul-new-${kind}`}
                          className={newMode === kind ? "tw-chip tw-chip-on" : "tw-chip"}
                          onClick={() => { setNewMode(kind); setSelected([]); setError(""); }}>
                    {kind === "direct" ? (ar ? "شات خاص" : "Private chat") : (ar ? "جروب" : "Group")}
                  </button>
                ))}
                </div>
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
                      <PersonMark name={p.name} role={p.role} avatarUrl={p.avatar_url} size="sm" />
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
