"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Person = { id: string; name: string; role: string; branch_name_ar: string; branch_name_en: string };
type Participant = { id: string; name: string; role: string; branch_ar: string; branch_en: string };
type Conversation = { id: string; kind: "direct" | "group"; title: string | null; last_message: string | null; last_message_type: string | null; last_message_at: string | null; last_sender_id: string | null; unread_count: number; participants: Participant[] };
type Product = { id: string; branch_id?: string | null; sku: string; name_ar: string; name_en: string; barcode: string | null; price: string; stock: number; category: string | null; form?: string | null; unit?: string | null; branch_name_ar?: string; branch_name_en?: string };
type Message = { id: string; sender_id: string; sender_name: string; message_type: string; body: string; created_at: string; product_snapshot: Product | null; receipts?: { user_id: string; read_at: string | null }[] };

export function TawasulApp({ locale, meId, meName }: { locale: "ar" | "en"; meId: string; meName: string }) {
  const ar = locale === "ar";
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [newMode, setNewMode] = useState<"direct" | "group" | null>(null);
  const [showProducts, setShowProducts] = useState(false);
  const [productQuery, setProductQuery] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mobileChat, setMobileChat] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const active = conversations.find(c => c.id === activeId) ?? null;

  const refreshConversations = useCallback(async () => {
    try {
      const r = await fetch("/api/tawasul/conversations", { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      setConversations(data.conversations ?? []);
    } catch {}
  }, []);

  const refreshMessages = useCallback(async () => {
    if (!activeId) return;
    try {
      const r = await fetch(`/api/tawasul/messages?conversation=${encodeURIComponent(activeId)}`, { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      setMessages(data.messages ?? []);
      refreshConversations();
    } catch {}
  }, [activeId, refreshConversations]);

  useEffect(() => {
    refreshConversations();
    const timer = window.setInterval(refreshConversations, 5000);
    return () => window.clearInterval(timer);
  }, [refreshConversations]);

  useEffect(() => {
    if (!activeId) { setMessages([]); return; }
    refreshMessages();
    const timer = window.setInterval(refreshMessages, 3000);
    return () => window.clearInterval(timer);
  }, [activeId, refreshMessages]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length, activeId]);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/tawasul/users?q=${encodeURIComponent(search)}`, { cache: "no-store" });
        if (r.ok) setPeople((await r.json()).users ?? []);
      } catch {}
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!showProducts || productQuery.trim().length < 2) { setProducts([]); return; }
    const timer = window.setTimeout(async () => {
      try {
        const r = await fetch(`/api/tawasul/products?q=${encodeURIComponent(productQuery)}`, { cache: "no-store" });
        if (r.ok) setProducts((await r.json()).products ?? []);
      } catch {}
    }, 250);
    return () => window.clearTimeout(timer);
  }, [productQuery, showProducts]);

  const conversationTitle = useCallback((c: Conversation) => {
    if (c.kind === "group") return c.title || (ar ? "مجموعة تواصل" : "Team group");
    const other = c.participants?.find(p => p.id !== meId);
    return other?.name || (ar ? "محادثة خاصة" : "Private chat");
  }, [ar, meId]);

  const conversationSubtitle = useCallback((c: Conversation) => {
    if (c.kind === "group") return ar ? `${c.participants?.length ?? 0} أعضاء` : `${c.participants?.length ?? 0} members`;
    const other = c.participants?.find(p => p.id !== meId);
    return other ? (ar ? other.branch_ar : other.branch_en) : (ar ? "تواصل داخلي" : "Internal chat");
  }, [ar, meId]);

  const startConversation = async () => {
    if (selected.length < (newMode === "group" ? 2 : 1)) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/tawasul/conversations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: newMode, title: groupTitle, participant_ids: selected }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "request_failed");
      await refreshConversations();
      setActiveId(data.id); setMobileChat(true); setNewMode(null); setSelected([]); setGroupTitle(""); setSearch("");
    } catch (e) { setError(ar ? "تعذّر إنشاء المحادثة. حاول مرة أخرى." : "Could not create the conversation."); }
    finally { setBusy(false); }
  };

  const send = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || !activeId || busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/tawasul/messages", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversation_id: activeId, body }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "send_failed");
      setDraft("");
      await refreshMessages();
    } catch { setError(ar ? "تعذّر إرسال الرسالة. تحقق من الاتصال." : "Message could not be sent. Check your connection."); }
    finally { setBusy(false); }
  };

  const shareProduct = async (product: Product) => {
    if (!activeId || busy) return;
    setBusy(true);
    try {
      const label = ar ? product.name_ar : product.name_en;
      const r = await fetch("/api/tawasul/messages", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversation_id: activeId, message_type: "product", product_id: product.id, branch_id: product.branch_id ?? undefined, body: label }) });
      if (!r.ok) throw new Error("share_failed");
      setShowProducts(false); setProductQuery(""); await refreshMessages();
    } catch { setError(ar ? "تعذّرت مشاركة الصنف." : "Could not share the product."); }
    finally { setBusy(false); }
  };

  const visible = useMemo(() => conversations.filter(c => {
    const title = conversationTitle(c).toLowerCase();
    return !search.trim() || title.includes(search.toLowerCase()) || (c.last_message ?? "").toLowerCase().includes(search.toLowerCase());
  }), [conversations, conversationTitle, search]);

  const formatTime = (value: string | null) => value ? new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "";
  const dateLabel = (value: string) => new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", { day: "numeric", month: "short" }).format(new Date(value));
  const roleLabel = (role: string) => role === "owner" ? (ar ? "مالك النظام" : "Owner") : role === "manager" ? (ar ? "مدير فرع" : "Branch manager") : (ar ? "كاشير" : "Cashier");

  return (
    <section className="tawasul-shell overflow-hidden rounded-[28px] border border-line bg-surface shadow-[0_24px_80px_-42px_rgba(10,35,66,.45)]" dir={ar ? "rtl" : "ltr"}>
      <header className="relative overflow-hidden bg-[#0A2342] px-5 py-5 text-white sm:px-7">
        <div className="tawasul-orb tawasul-orb-one" /><div className="tawasul-orb tawasul-orb-two" />
        <div className="relative z-[1] flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="tawasul-phone-mark grid h-[58px] w-[42px] shrink-0 place-items-center rounded-[13px] border border-white/40 bg-white/10 shadow-lg">
              <div className="relative flex h-[46px] w-[34px] flex-col items-center rounded-[8px] bg-gradient-to-b from-white to-slate-100 p-1 text-[#0A2342]">
                <span className="absolute top-[3px] h-[3px] w-3 rounded-full bg-[#0A2342]/50" />
                <span className="mt-2 text-[9px] font-black tracking-tight">Pharma</span>
                <span className="mt-1 text-[15px]">📱</span>
                <span className="mt-auto mb-0.5 h-1 w-1 rounded-full bg-[#D4AF37]" />
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">PHARMA · CONNECT</p>
              <h1 className="mt-1 truncate text-2xl font-extrabold tracking-tight sm:text-[30px]">تواصل <span className="text-white/80">| Pharma 📱</span></h1>
              <p className="mt-1 text-xs text-blue-100/75 sm:text-sm">{ar ? "مساحة التواصل الداخلي لجميع فروع الصيدلية" : "Internal communication across every pharmacy branch"}</p>
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-100 sm:flex"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />{meName || (ar ? "عضو الفريق" : "Team member")}</div>
        </div>
      </header>

      <div className="grid min-h-[650px] md:grid-cols-[minmax(270px,340px)_minmax(0,1fr)]">
        <aside className={`tawasul-list-panel border-b border-line bg-surface-2/40 md:border-b-0 ${mobileChat ? "hidden md:block" : ""}`}>
          <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-4 sm:px-5">
            <div><h2 className="text-lg font-extrabold text-ink">{ar ? "المحادثات" : "Chats"}</h2><p className="text-[11px] text-muted">{ar ? "تواصل خاص ومجموعات الفروع" : "Private and branch group chats"}</p></div>
            <button onClick={() => { setNewMode("direct"); setSelected([]); setSearch(""); setError(""); }} className="grid h-11 w-11 place-items-center rounded-2xl bg-[#0A2342] text-white shadow-lg shadow-blue-950/15 transition hover:-translate-y-0.5 hover:bg-[#164E8F]" aria-label={ar ? "محادثة جديدة" : "New chat"} title={ar ? "محادثة جديدة" : "New chat"}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            </button>
          </div>
          <div className="px-4 pb-3 sm:px-5"><div className="relative"><span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-muted">⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder={ar ? "ابحث في المحادثات..." : "Search conversations..."} className="h-11 w-full rounded-2xl border border-line bg-surface px-10 text-sm text-ink outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10" /></div></div>
          <div className="flex gap-2 px-4 pb-3 sm:px-5"><button onClick={() => { setNewMode("direct"); setSelected([]); setSearch(""); }} className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:border-blue-300">{ar ? "＋ رسالة خاصة" : "＋ Direct"}</button><button onClick={() => { setNewMode("group"); setSelected([]); setSearch(""); }} className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:border-blue-300">{ar ? "＋ مجموعة" : "＋ Group"}</button></div>
          <div className="tawasul-conversation-scroll max-h-[460px] overflow-y-auto px-2 pb-3 md:max-h-[590px]">
            {visible.map(c => <button key={c.id} onClick={() => { setActiveId(c.id); setMobileChat(true); }} className={`group flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-start transition duration-200 hover:bg-surface ${activeId === c.id ? "bg-surface shadow-sm ring-1 ring-blue-500/15" : ""}`}>
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-[17px] text-sm font-extrabold text-white shadow-sm ${c.kind === "group" ? "bg-gradient-to-br from-violet-500 to-indigo-700" : "bg-gradient-to-br from-cyan-600 to-blue-800"}`}>{c.kind === "group" ? "👥" : conversationTitle(c).trim().slice(0,1)}</span>
              <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-extrabold text-ink">{conversationTitle(c)}</span><span className="shrink-0 text-[10px] text-muted">{formatTime(c.last_message_at)}</span></span><span className="mt-1 flex items-center justify-between gap-2"><span className="truncate text-xs text-muted">{c.last_message_type === "product" ? (ar ? "📦 صنف تمت مشاركته" : "📦 Product shared") : c.last_message || conversationSubtitle(c)}</span>{Number(c.unread_count) > 0 ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-emerald-500 px-1 text-[10px] font-black text-white">{c.unread_count}</span> : null}</span></span>
            </button>)}
            {!visible.length ? <div className="px-5 py-12 text-center"><div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-surface text-2xl">💬</div><p className="text-sm font-bold text-ink">{ar ? "لا توجد محادثات بعد" : "No conversations yet"}</p><p className="mt-1 text-xs text-muted">{ar ? "ابدأ محادثة مع أحد أعضاء الفريق" : "Start a conversation with your team"}</p></div> : null}
          </div>
        </aside>

        <div className={`relative flex min-h-[650px] min-w-0 flex-col bg-[radial-gradient(ellipse_at_top,_rgba(22,78,143,.07),_transparent_55%)] ${!mobileChat ? "hidden md:flex" : "flex"}`}>
          {active ? <>
            <div className="flex items-center gap-3 border-b border-line bg-surface/90 px-4 py-3 backdrop-blur sm:px-6">
              <button onClick={() => setMobileChat(false)} className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-surface-2 md:hidden" aria-label={ar ? "رجوع للمحادثات" : "Back to chats"}>←</button>
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-[#164E8F] to-[#0A2342] text-lg font-extrabold text-white">{active.kind === "group" ? "👥" : conversationTitle(active).slice(0,1)}</div>
              <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-extrabold text-ink">{conversationTitle(active)}</h2><p className="truncate text-[11px] text-muted">{conversationSubtitle(active)}</p></div>
              <span className="hidden rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300 sm:inline-flex">{ar ? "محادثة داخلية آمنة" : "Private team conversation"}</span>
            </div>
            <div className="flex items-center justify-center px-4 py-3"><span className="rounded-full border border-line bg-surface/80 px-4 py-1.5 text-[10px] font-semibold text-muted">{ar ? "رسائل الفريق · محفوظة داخل Pharma" : "Team messages · stored in Pharma"}</span></div>
            <div className="tawasul-message-scroll flex-1 space-y-3 overflow-y-auto px-3 pb-5 sm:px-6">
              {messages.map(m => {
                const mine = m.sender_id === meId;
                return <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[88%] rounded-[20px] px-4 py-3 shadow-sm sm:max-w-[76%] ${mine ? "rounded-ee-md bg-[#0A2342] text-white" : "rounded-es-md border border-line bg-surface text-ink"}`}>
                    {!mine ? <p className="mb-1 text-[10px] font-extrabold text-blue-600 dark:text-blue-300">{m.sender_name}</p> : null}
                    {m.message_type === "product" && m.product_snapshot ? <div className={`mb-2 min-w-[210px] rounded-xl p-3 ${mine ? "bg-white/10" : "bg-surface-2"}`}><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-500/15 text-lg">📦</span><div className="min-w-0"><p className="text-xs font-extrabold">{ar ? m.product_snapshot.name_ar : m.product_snapshot.name_en}</p><p className={`text-[10px] ${mine ? "text-blue-100" : "text-muted"}`}>{m.product_snapshot.sku}{m.product_snapshot.form ? ` · ${m.product_snapshot.form}` : ""}{m.product_snapshot.unit ? ` · ${m.product_snapshot.unit}` : ""} · {ar ? m.product_snapshot.branch_name_ar : m.product_snapshot.branch_name_en}</p></div></div><div className="mt-2 flex justify-between text-xs"><span>{ar ? "السعر" : "Price"}</span><b>{Number(m.product_snapshot.price) > 0 ? `${Number(m.product_snapshot.price).toLocaleString(ar ? "ar-EG" : "en-US")} ${ar ? "ج.م" : "EGP"}` : (ar ? "غير مسجل" : "Not set")}</b></div><div className="mt-1 flex justify-between text-xs"><span>{ar ? "المتاح" : "Available"}</span><b>{Number(m.product_snapshot.stock).toLocaleString(ar ? "ar-EG" : "en-US")}</b></div></div> : null}
                    {m.body && m.message_type !== "product" ? <p className="whitespace-pre-wrap break-words text-[13px] leading-7">{m.body}</p> : null}
                    <div className={`mt-1 flex items-center justify-end gap-1.5 text-[9px] ${mine ? "text-blue-100/75" : "text-muted"}`}><span>{formatTime(m.created_at)}</span>{mine ? <span aria-label={ar ? "تم الإرسال" : "Sent"}>{m.receipts?.some(r => r.read_at) ? "✓✓" : "✓"}</span> : null}</div>
                  </div>
                </div>;
              })}
              {!messages.length ? <div className="grid min-h-[300px] place-items-center text-center"><div><div className="mb-3 text-4xl">👋</div><p className="text-sm font-bold text-ink">{ar ? "ابدأ المحادثة" : "Start the conversation"}</p><p className="mt-1 text-xs text-muted">{ar ? "أرسل رسالة أو شارك صنفاً من قاعدة بيانات Pharma" : "Send a message or share an item from the Pharma catalogue"}</p></div></div> : null}
              <div ref={bottomRef} />
            </div>
            {error ? <p className="px-5 pb-2 text-xs font-semibold text-rose-600">{error}</p> : null}
            <form onSubmit={send} className="border-t border-line bg-surface/95 p-3 backdrop-blur sm:px-5 sm:py-4">
              <div className="flex items-end gap-2 rounded-[22px] border border-line bg-surface-2/60 p-2 transition focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-500/10">
                <button type="button" onClick={() => { setShowProducts(true); setProductQuery(""); }} title={ar ? "مشاركة صنف" : "Share product"} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#164E8F] transition hover:bg-blue-100/70 dark:hover:bg-blue-950/40"><span className="text-xl">＋</span></button>
                <textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} rows={1} maxLength={4000} placeholder={ar ? "اكتب رسالتك أو تعليماتك..." : "Write a message or instruction..."} className="max-h-32 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-ink outline-none placeholder:text-muted" />
                <button disabled={!draft.trim() || busy} className="grid h-10 w-11 shrink-0 place-items-center rounded-xl bg-[#0A2342] text-white shadow-md transition hover:bg-[#164E8F] disabled:cursor-not-allowed disabled:opacity-40" aria-label={ar ? "إرسال" : "Send"}><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></svg></button>
              </div>
              <p className="mt-2 px-2 text-[9px] text-muted">{ar ? "Enter للإرسال · Shift + Enter لسطر جديد · + لمشاركة صنف" : "Enter to send · Shift + Enter for a new line · + to share a product"}</p>
            </form>
          </> : <div className="hidden flex-1 flex-col items-center justify-center px-6 text-center md:flex"><div className="tawasul-welcome-phone mb-5 grid h-32 w-24 place-items-center rounded-[30px] border-[5px] border-[#0A2342] bg-gradient-to-br from-[#164E8F] to-[#0A2342] text-5xl text-white shadow-2xl">📱</div><h2 className="text-xl font-extrabold text-ink">{ar ? "أهلاً بك في تواصل Pharma" : "Welcome to Pharma Connect"}</h2><p className="mt-2 max-w-sm text-sm leading-7 text-muted">{ar ? "اختر محادثة من القائمة أو ابدأ محادثة جديدة مع زملائك في أي فرع." : "Choose a conversation or start a new one with colleagues in any branch."}</p></div>}
        </div>
      </div>

      {newMode ? <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/55 p-3 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) setNewMode(null); }}><div className="w-full max-w-lg overflow-hidden rounded-[26px] border border-line bg-surface shadow-2xl">
        <div className="bg-[#0A2342] px-5 py-4 text-white"><div className="flex items-center justify-between"><div><p className="text-[10px] font-bold tracking-[.18em] text-cyan-200">PHARMA · CONNECT</p><h3 className="mt-1 text-lg font-extrabold">{newMode === "group" ? (ar ? "إنشاء مجموعة جديدة" : "Create a group") : (ar ? "محادثة خاصة جديدة" : "New direct chat")}</h3></div><button onClick={() => setNewMode(null)} className="grid h-9 w-9 place-items-center rounded-xl bg-white/10">×</button></div></div>
        <div className="p-5">{newMode === "group" ? <input value={groupTitle} onChange={e => setGroupTitle(e.target.value)} placeholder={ar ? "اسم المجموعة" : "Group name"} className="mb-3 h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-blue-400" /> : null}
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder={ar ? "ابحث بالاسم أو البريد أو الفرع..." : "Search by name, email or branch..."} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-blue-400" />
          <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">{people.map(p => <button key={p.id} onClick={() => setSelected(old => old.includes(p.id) ? old.filter(x => x !== p.id) : newMode === "direct" ? [p.id] : [...old, p.id].slice(0,49))} className={`flex w-full items-center gap-3 rounded-xl p-3 text-start hover:bg-surface-2 ${selected.includes(p.id) ? "bg-blue-50 ring-1 ring-blue-300 dark:bg-blue-950/30" : ""}`}><span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-cyan-600 to-blue-900 font-bold text-white">{p.name.slice(0,1)}</span><span className="min-w-0 flex-1"><b className="block truncate text-sm text-ink">{p.name}</b><span className="block truncate text-[10px] text-muted">{roleLabel(p.role)} · {ar ? p.branch_name_ar : p.branch_name_en}</span></span><span className={`grid h-5 w-5 place-items-center rounded-full border ${selected.includes(p.id) ? "border-blue-600 bg-blue-600 text-white" : "border-line"}`}>{selected.includes(p.id) ? "✓" : ""}</span></button>)}</div>
          {error ? <p className="mt-2 text-xs text-rose-600">{error}</p> : null}
          <div className="mt-4 flex items-center justify-between gap-3"><span className="text-xs text-muted">{ar ? `تم اختيار ${selected.length}` : `${selected.length} selected`}</span><button disabled={busy || selected.length < (newMode === "group" ? 2 : 1)} onClick={startConversation} className="rounded-xl bg-[#0A2342] px-5 py-3 text-xs font-extrabold text-white transition hover:bg-[#164E8F] disabled:opacity-40">{ar ? "بدء المحادثة" : "Start chat"}</button></div>
        </div></div></div> : null}

      {showProducts ? <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/55 p-3 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) setShowProducts(false); }}><div className="w-full max-w-xl overflow-hidden rounded-[26px] border border-line bg-surface shadow-2xl"><div className="bg-[#0A2342] px-5 py-4 text-white"><div className="flex items-center justify-between"><div><p className="text-[10px] font-bold tracking-[.18em] text-cyan-200">PHARMA · CATALOGUE</p><h3 className="mt-1 text-lg font-extrabold">{ar ? "مشاركة صنف من قاعدة البيانات" : "Share a catalogue item"}</h3></div><button onClick={() => setShowProducts(false)} className="grid h-9 w-9 place-items-center rounded-xl bg-white/10">×</button></div></div><div className="p-5"><input autoFocus value={productQuery} onChange={e => setProductQuery(e.target.value)} placeholder={ar ? "ابحث باسم الصنف أو الكود أو الباركود..." : "Search by product name, SKU or barcode..."} className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-blue-400" /><div className="mt-3 max-h-72 space-y-2 overflow-y-auto">{products.map(p => <button key={p.id + ":" + (p.branch_id || "none")} onClick={() => shareProduct(p)} className="flex w-full items-center gap-3 rounded-xl border border-line p-3 text-start transition hover:border-blue-300 hover:bg-surface-2"><span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/10 text-xl">📦</span><span className="min-w-0 flex-1"><b className="block truncate text-sm text-ink">{ar ? p.name_ar : p.name_en}</b><span className="block text-[10px] text-muted">{p.sku} · {p.form || p.category || ""}{p.unit ? ` · ${p.unit}` : ""} · {ar ? (p.branch_name_ar || "الفرع") : (p.branch_name_en || "Branch")} · {ar ? "المتاح" : "Stock"}: {p.stock}</span></span><b className="shrink-0 text-xs text-ink">{Number(p.price) > 0 ? `${Number(p.price).toLocaleString(ar ? "ar-EG" : "en-US")} ${ar ? "ج.م" : "EGP"}` : (ar ? "غير مسجل" : "Not set")}</b></button>)}{productQuery.length >= 2 && !products.length ? <p className="py-8 text-center text-xs text-muted">{ar ? "لا توجد أصناف مطابقة" : "No matching products"}</p> : null}</div></div></div></div> : null}
    </section>
  );
}
