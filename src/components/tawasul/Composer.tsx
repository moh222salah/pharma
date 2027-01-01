"use client";

import { useEffect, useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import { I } from "./icons";
import { compressImage, EMOJIS, preview, s, seconds, type Msg, type OutboxItem } from "./util";

export type Outgoing = { body: string; message_type: string; file?: OutboxItem["file"]; localUrl?: string };
const MAX_SECONDS = 120;

export function Composer({ locale, conversationId, replying, editing, onCancel, onSend, onEdit, onShareItem, onTyping, onError }: {
  locale: Locale; conversationId: string; replying: Msg | null; editing: Msg | null;
  onCancel: () => void; onSend: (out: Outgoing) => void; onEdit: (m: Msg, body: string) => void;
  onShareItem: () => void; onTyping: (typing: boolean) => void; onError: (message: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [panel, setPanel] = useState<"" | "attach" | "emoji">("");
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const rec = useRef<{ recorder: MediaRecorder; keep: boolean; started: number; timer: number; levels: number[]; ctx: AudioContext | null } | null>(null);
  const typedAt = useRef(0);
  const key = `pharma-tawasul-draft-${conversationId}`;

  // Each conversation keeps the words not yet sent.
  useEffect(() => {
    try { setDraft(localStorage.getItem(key) ?? ""); } catch { setDraft(""); }
    setUrgent(false); setPanel("");
  }, [key]);
  useEffect(() => { if (editing) { setDraft(editing.body); input.current?.focus(); } }, [editing]);
  useEffect(() => { if (replying) input.current?.focus(); }, [replying]);
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [draft, recording]);
  useEffect(() => () => stop(false), [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (value: string) => {
    setDraft(value);
    if (!editing) { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch {} }
    if (value && Date.now() - typedAt.current > 3000) { typedAt.current = Date.now(); onTyping(true); }
  };
  const clear = () => { change(""); typedAt.current = 0; };

  const submit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body) return;
    if (editing) onEdit(editing, body);
    else onSend({ body, message_type: urgent ? "announcement" : "text" });
    clear(); setUrgent(false); setPanel("");
    input.current?.focus();
  };

  const picked = async (list: FileList | null) => {
    const file = list?.[0];
    setPanel("");
    if (!file) return;
    if (!navigator.onLine) return onError(s(locale, "needNet"));
    try {
      const out = await compressImage(file);
      onSend({ body: draft.trim(), message_type: "image", file: out.file, localUrl: out.url });
      clear();
    } catch { onError(s(locale, "badImage")); }
  };

  function stop(keep: boolean) {
    const live = rec.current;
    if (!live) return;
    live.keep = keep;
    window.clearInterval(live.timer);
    if (live.recorder.state !== "inactive") live.recorder.stop();
    rec.current = null;
    setRecording(false);
  }

  const record = async () => {
    if (!navigator.onLine) return onError(s(locale, "needNet"));
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 24000 });
      const chunks: Blob[] = [];
      let ctx: AudioContext | null = null, analyser: AnalyserNode | null = null;
      try {
        ctx = new AudioContext();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        ctx.createMediaStreamSource(stream).connect(analyser);
      } catch {}
      const samples = new Uint8Array(256);
      const live = { recorder, keep: false, started: Date.now(), timer: 0, levels: [] as number[], ctx };
      live.timer = window.setInterval(() => {
        const secs = (Date.now() - live.started) / 1000;
        setElapsed(secs);
        if (analyser) {
          analyser.getByteTimeDomainData(samples);
          live.levels.push(Math.max(...samples.map((v) => Math.abs(v - 128))));
        }
        if (secs >= MAX_SECONDS) stop(true);
      }, 120);
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        void live.ctx?.close();
        const duration = (Date.now() - live.started) / 1000;
        if (!live.keep || duration < 0.6) return;
        const blob = new Blob(chunks, { type: (mime ?? recorder.mimeType).split(";")[0] });
        const top = Math.max(1, ...live.levels);
        const count = Math.min(40, live.levels.length);
        const peaks = Array.from({ length: count }, (_, i) =>
          Math.round((live.levels[Math.floor((i * live.levels.length) / count)] / top) * 100));
        const reader = new FileReader();
        reader.onload = () => {
          const url = String(reader.result);
          onSend({ body: "", message_type: "audio", localUrl: URL.createObjectURL(blob),
            file: { data: url.slice(url.indexOf(",") + 1), mime: blob.type, duration, peaks } });
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      rec.current = live;
      setElapsed(0); setRecording(true); setPanel("");
    } catch { onError(s(locale, "noMic")); }
  };

  const quoted = editing ?? replying;
  return (
    <form className="tw-composer" onSubmit={submit}>
      {quoted ? (
        <div className="tw-replying">
          <div><b>{editing ? s(locale, "editing") : quoted.sender_name}</b><span>{preview(locale, quoted.message_type, quoted.body)}</span></div>
          <button type="button" className="tw-icon" onClick={() => { if (editing) clear(); onCancel(); }} aria-label={s(locale, "cancel")}><I name="close" /></button>
        </div>
      ) : null}
      {urgent ? <p className="tw-urgent"><I name="horn" />{s(locale, "noticeTitle")}</p> : null}
      {panel === "attach" ? (
        <div className="tw-attach-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => camera.current?.click()}><span className="a"><I name="camera" /></span>{s(locale, "camera")}</button>
          <button type="button" role="menuitem" onClick={() => gallery.current?.click()}><span className="b"><I name="image" /></span>{s(locale, "gallery")}</button>
          <button type="button" role="menuitem" onClick={() => { setPanel(""); onShareItem(); }} aria-label={t(locale, "chat_share_item")}><span className="c"><I name="box" /></span>{s(locale, "product")}</button>
          <button type="button" role="menuitem" data-testid="tawasul-notice" aria-pressed={urgent} onClick={() => { setUrgent((v) => !v); setPanel(""); }}><span className="d"><I name="horn" /></span>{s(locale, "notice")}</button>
        </div>
      ) : null}
      {panel === "emoji" ? (
        <div className="tw-emojis">
          {EMOJIS.map((e) => <button key={e} type="button" onClick={() => change(draft + e)}>{e}</button>)}
        </div>
      ) : null}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void picked(e.target.files); e.target.value = ""; }} />
      <input ref={gallery} type="file" accept="image/*" hidden data-testid="tawasul-file" onChange={(e) => { void picked(e.target.files); e.target.value = ""; }} />
      {recording ? (
        <div className="tw-bar">
          <button type="button" className="tw-icon tw-icon-bad" onClick={() => stop(false)} aria-label={s(locale, "cancel")}><I name="trash" /></button>
          <div className="tw-recording"><i />{seconds(elapsed)}<span className="tw-recbars">{Array.from({ length: 18 }, (_, i) => <b key={i} style={{ animationDelay: `${(i % 6) * 0.11}s` }} />)}</span></div>
          <button type="button" className="tw-round" onClick={() => stop(true)} aria-label={t(locale, "chat_send")}><I name="send" /></button>
        </div>
      ) : (
        <div className="tw-bar">
          <div className="tw-field-wrap">
            <button type="button" className="tw-icon" onClick={() => setPanel((p) => (p === "emoji" ? "" : "emoji"))} aria-label={s(locale, "emoji")} aria-expanded={panel === "emoji"}><I name="smile" /></button>
            <textarea ref={input} value={draft} onChange={(e) => change(e.target.value)} rows={1} maxLength={4000} dir="auto"
                      onFocus={() => setPanel("")} onBlur={() => { if (typedAt.current) { typedAt.current = 0; onTyping(false); } }}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); submit(); } }}
                      placeholder={t(locale, "chat_placeholder")} aria-label={t(locale, "chat_placeholder")} className="tw-input" />
            {!editing ? <button type="button" className="tw-icon tw-attach" onClick={() => setPanel((p) => (p === "attach" ? "" : "attach"))} aria-label={s(locale, "attach")} aria-expanded={panel === "attach"}><I name="clip" /></button> : null}
            {!draft && !editing ? <button type="button" className="tw-icon" onClick={() => camera.current?.click()} aria-label={s(locale, "camera")}><I name="camera" /></button> : null}
          </div>
          {draft.trim() || editing ? (
            <button type="submit" className="tw-round tw-send" disabled={!draft.trim()} aria-label={t(locale, "chat_send")}><I name="send" /></button>
          ) : (
            <button type="button" className="tw-round tw-mic" onClick={() => void record()} aria-label={s(locale, "record")}><I name="mic" /></button>
          )}
        </div>
      )}
    </form>
  );
}
