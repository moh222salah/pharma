"use client";

import { useEffect, useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import { bilingual } from "@/lib/lexicon";
import { I, Ticks } from "./icons";
import { clock, hue, money, preview, qty, s, seconds, type Msg } from "./util";

export function Voice({ src, duration, peaks }: { src: string; duration: number; peaks: number[] }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [rate, setRate] = useState(1);
  useEffect(() => () => { audio.current?.pause(); }, []);
  const ensure = () => {
    if (!audio.current) {
      const a = new Audio(src);
      a.ontimeupdate = () => setAt(a.currentTime);
      a.onpause = () => setPlaying(false);
      a.onplay = () => setPlaying(true);
      a.onended = () => { setPlaying(false); setAt(0); };
      audio.current = a;
    }
    audio.current.playbackRate = rate;
    return audio.current;
  };
  const bars = peaks.length ? peaks : Array.from({ length: 32 }, (_, i) => 30 + ((i * 37) % 50));
  const done = duration ? at / duration : 0;
  return (
    <div className="tw-voice" dir="ltr">
      <button type="button" className="tw-voice-play" aria-label={playing ? "pause" : "play"}
              onClick={() => { const a = ensure(); if (a.paused) void a.play().catch(() => setPlaying(false)); else a.pause(); }}>
        <I name={playing ? "pause" : "play"} fill={!playing} />
      </button>
      <span className="tw-wave" onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const a = ensure();
        a.currentTime = ((e.clientX - box.left) / box.width) * duration;
        setAt(a.currentTime);
      }}>
        {bars.map((p, i) => <i key={i} className={i / bars.length < done ? "on" : ""} style={{ height: `${Math.max(14, p)}%` }} />)}
      </span>
      <span className="tw-voice-time">{seconds(playing || at ? at : duration)}</span>
      <button type="button" className="tw-voice-rate" onClick={() => {
        const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
        setRate(next);
        if (audio.current) audio.current.playbackRate = next;
      }}>{rate}×</button>
    </div>
  );
}

function linked(text: string) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
    i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" dir="ltr">{part}</a> : part);
}

export function Bubble({ m, mine, group, tail, locale, flash, onMenu, onReply, onRetry, onImage, onJump, onReactions }: {
  m: Msg; mine: boolean; group: boolean; tail: boolean; locale: Locale; flash: boolean;
  onMenu: (m: Msg) => void; onReply: (m: Msg) => void; onRetry: (m: Msg) => void;
  onImage: (src: string) => void; onJump: (id: string) => void; onReactions: (m: Msg) => void;
}) {
  const ar = locale === "ar";
  const touch = useRef<{ x: number; y: number; timer: number } | null>(null);
  const [drag, setDrag] = useState(0);
  const usable = !m.local && !m.deleted;
  const readers = m.receipts?.filter((r) => r.read_at).length ?? 0;
  const total = m.receipts?.length ?? 0;
  const src = m.localUrl ?? (m.file ? `/api/tawasul/files/${m.file.id}` : "");
  const counts = [...(m.reactions ?? []).reduce((map, r) => map.set(r.emoji, (map.get(r.emoji) ?? 0) + 1), new Map<string, number>())];
  const end = () => { if (touch.current) window.clearTimeout(touch.current.timer); touch.current = null; };

  return (
    <div className={`tw-row${mine ? " tw-row-mine" : ""}${tail ? " tw-row-tail" : ""}`} id={`tw-${m.id}`}>
      <div
        className={`tw-msg${mine ? " tw-msg-mine" : ""}${m.message_type === "announcement" && !m.deleted ? " tw-msg-notice" : ""}${m.message_type === "image" ? " tw-msg-image" : ""}${flash ? " tw-flash" : ""}`}
        style={drag ? { transform: `translateX(${drag}px)` } : undefined}
        onContextMenu={(e) => { if (usable) { e.preventDefault(); onMenu(m); } }}
        onTouchStart={(e) => {
          if (!usable) return;
          const p = e.touches[0];
          touch.current = { x: p.clientX, y: p.clientY, timer: window.setTimeout(() => { touch.current = null; setDrag(0); onMenu(m); }, 480) };
        }}
        onTouchMove={(e) => {
          if (!touch.current) return;
          const dx = e.touches[0].clientX - touch.current.x, dy = e.touches[0].clientY - touch.current.y;
          if (Math.abs(dx) > 8 || Math.abs(dy) > 8) window.clearTimeout(touch.current.timer);
          // Pull a bubble towards the end of the line to answer it.
          const along = ar ? -dx : dx;
          setDrag(Math.abs(dy) < 30 && along > 10 ? (ar ? -1 : 1) * Math.min(along, 70) : 0);
        }}
        onTouchEnd={() => { if (Math.abs(drag) > 52) onReply(m); setDrag(0); end(); }}
        onTouchCancel={() => { setDrag(0); end(); }}
      >
        {m.deleted ? <p className="tw-deleted">{s(locale, "deleted")}</p> : (
          <>
            {m.message_type === "announcement" ? <p className="tw-notice">{s(locale, "noticeTitle")}</p> : null}
            {!mine && group && tail ? <p className="tw-sender" style={{ color: `hsl(${hue(m.sender_id)} 62% var(--tw-name-l))` }}>{m.sender_name}</p> : null}
            {m.forwarded ? <p className="tw-forwarded"><I name="forward" />{s(locale, "forwarded")}</p> : null}
            {m.reply ? (
              <button type="button" className="tw-quote" onClick={() => onJump(m.reply!.id)}>
                <b>{m.reply.sender_name}</b>
                <span>{m.reply.deleted ? s(locale, "deleted") : preview(locale, m.reply.message_type, m.reply.body)}</span>
              </button>
            ) : null}
            {m.message_type === "image" && src ? (
              <button type="button" className="tw-photo" onClick={() => onImage(src)}
                      style={{ aspectRatio: m.file?.meta?.width && m.file.meta.height ? `${m.file.meta.width} / ${m.file.meta.height}` : undefined }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={s(locale, "photo")} loading="lazy" />
              </button>
            ) : null}
            {m.message_type === "audio" && src ? <Voice src={src} duration={m.file?.meta?.duration ?? 0} peaks={m.file?.meta?.peaks ?? []} /> : null}
            {m.message_type === "product" && m.product_snapshot ? (
              <div className="tw-card">
                <div className="tw-card-head">
                  <span className="tw-card-mark" aria-hidden><I name="box" /></span>
                  <span className="tw-card-name">{ar ? m.product_snapshot.name_ar : m.product_snapshot.name_en}</span>
                </div>
                <div className="tw-card-row"><span>{t(locale, "chat_price")}</span><b>{money(locale, m.product_snapshot.price)}</b></div>
                <div className="tw-card-row"><span>{t(locale, "chat_stock")}</span><b>{qty(locale, Number(m.product_snapshot.stock))}</b></div>
                <p className="tw-card-meta">{m.product_snapshot.sku}{bilingual(m.product_snapshot.form, locale) ? ` · ${bilingual(m.product_snapshot.form, locale)}` : ""}{m.product_snapshot.unit ? ` · ${m.product_snapshot.unit}` : ""}</p>
              </div>
            ) : null}
            {m.body && m.message_type !== "product" ? <p className="tw-text" dir="auto">{linked(m.body)}</p> : null}
          </>
        )}
        <div className="tw-meta">
          {m.starred ? <I name="star" fill /> : null}
          {m.edited_at && !m.deleted ? <span>{s(locale, "edited")}</span> : null}
          <span>{clock(locale, m.created_at)}</span>
          {mine && !m.deleted ? (
            m.local === "queued" ? <span className="tw-state">{t(locale, "chat_queued")}</span>
              : m.local === "sending" ? <span className="tw-state">···</span>
              : m.local === "failed" ? (
                <button type="button" className="tw-state tw-state-bad" onClick={() => onRetry(m)}>{t(locale, "chat_failed")} · {t(locale, "chat_retry")}</button>
              ) : <span aria-label={total && readers === total ? t(locale, "chat_read") : t(locale, "chat_sent")}>
                <Ticks state={total && readers === total ? "read" : readers ? "some" : "sent"} />
              </span>
          ) : null}
        </div>
        {usable ? (
          <button type="button" className="tw-more" onClick={() => onMenu(m)} aria-label={s(locale, "more")}><I name="down" /></button>
        ) : null}
        {counts.length && !m.deleted ? (
          <button type="button" className="tw-reacts" onClick={() => onReactions(m)}>
            {counts.map(([emoji]) => <span key={emoji}>{emoji}</span>)}
            {(m.reactions?.length ?? 0) > 1 ? <b>{m.reactions!.length}</b> : null}
          </button>
        ) : null}
      </div>
    </div>
  );
}
