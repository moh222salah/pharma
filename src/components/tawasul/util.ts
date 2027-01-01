import { t, type Locale } from "@/lib/i18n";

export type Person = { id: string; name: string; role: string; branch_name_ar: string; branch_name_en: string };
export type Participant = { id: string; name: string; role: string; branch_ar: string; branch_en: string; online?: boolean; seen_at?: string | null };
export type Conversation = {
  id: string; kind: "direct" | "group"; title: string | null;
  last_message: string | null; last_message_type: string | null; last_message_at: string | null;
  last_sender_id: string | null; last_sender_name?: string | null; last_read?: boolean | null;
  unread_count: number; participants: Participant[]; typing?: string[] | null;
  pinned?: boolean; muted?: boolean; archived?: boolean;
};
export type Item = {
  id: string; sku: string; name_ar: string; name_en: string; barcode: string | null;
  price: string | null; stock: number; category: string | null; form?: string | null; unit?: string | null;
};
export type FileMeta = { duration?: number; peaks?: number[]; width?: number; height?: number };
export type Msg = {
  id: string; conversation_id: string; sender_id: string; sender_name: string; message_type: string; body: string;
  created_at: string; product_snapshot: Item | null; edited_at?: string | null; deleted?: boolean; forwarded?: boolean; starred?: boolean;
  reply?: { id: string; sender_name: string; message_type: string; body: string; deleted?: boolean } | null;
  reactions?: { emoji: string; user_id: string; name: string }[];
  receipts?: { user_id: string; name?: string; read_at: string | null }[];
  file?: { id: string; mime: string; meta: FileMeta | null } | null;
  /** Set only on a message that is still on this device. */
  local?: "sending" | "queued" | "failed";
  localUrl?: string;
};
export type OutboxItem = {
  localId: string; conversation_id: string; body: string; message_type: string; product_id?: string; item?: Item;
  created_at: string; reply_to?: string; reply?: Msg["reply"];
  file?: { data: string; mime: string } & FileMeta;
};

export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
export const EMOJIS = ["😀", "😁", "😂", "🤣", "😊", "😍", "😘", "😎", "🤔", "😅", "😉", "🙂", "😇", "🥳", "😴", "🤒", "😷", "😢", "😭", "😡", "👍", "👎", "👌", "👏", "🙏", "💪", "🤝", "👀", "❤️", "💙", "🔥", "✨", "🎉", "✅", "❌", "⚠️", "⏰", "📦", "🚚", "💊", "💉", "🩺", "🌡️", "🧾", "💰", "📞", "📍", "☕"];

const LRI = "\u2066", PDI = "\u2069", NBSP = "\u00a0";

/** Numbers are isolated left-to-right so Arabic never reverses an amount. No price is not zero. */
export function money(locale: Locale, value: string | null | undefined) {
  const n = value == null || value === "" ? NaN : Number(value);
  if (!Number.isFinite(n) || n === 0) return t(locale, "chat_no_price");
  return `${LRI}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${NBSP}${locale === "ar" ? "ج.م" : "EGP"}${PDI}`;
}
export function qty(locale: Locale, n: number) {
  if (!n || n <= 0) return t(locale, "chat_no_stock");
  return `${LRI}${n.toLocaleString("en-US")}${PDI}`;
}
export const cairoDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
export const clock = (locale: Locale, iso: string) =>
  new Date(iso).toLocaleTimeString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" });
export function dayLabel(locale: Locale, iso: string) {
  const day = cairoDay(iso);
  if (day === cairoDay(new Date().toISOString())) return t(locale, "chat_today");
  if (day === cairoDay(new Date(Date.now() - 86400000).toISOString())) return t(locale, "chat_yesterday");
  return new Date(iso).toLocaleDateString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short", timeZone: "Africa/Cairo" });
}
export const listStamp = (locale: Locale, iso: string | null) =>
  !iso ? "" : cairoDay(iso) === cairoDay(new Date().toISOString()) ? clock(locale, iso) : dayLabel(locale, iso);
export const seconds = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
export const hue = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);

const STRINGS = {
  online: ["متصل الآن", "online"], lastSeen: ["آخر ظهور", "last seen"], typing: ["يكتب الآن…", "typing…"],
  reply: ["رد", "Reply"], copy: ["نسخ", "Copy"], forward: ["إعادة توجيه", "Forward"], star: ["تمييز بنجمة", "Star"],
  unstar: ["إلغاء النجمة", "Unstar"], edit: ["تعديل", "Edit"], del: ["حذف لدى الجميع", "Delete for everyone"],
  confirmDel: ["تأكيد الحذف", "Confirm delete"], info: ["قرأها", "Read by"], nobody: ["لم تُقرأ بعد", "Not read yet"],
  deleted: ["تم حذف هذه الرسالة", "This message was deleted"], edited: ["معدّلة", "edited"], forwarded: ["مُعاد توجيهها", "Forwarded"],
  photo: ["صورة", "Photo"], voice: ["رسالة صوتية", "Voice message"], camera: ["الكاميرا", "Camera"], gallery: ["المعرض", "Gallery"],
  product: ["صنف", "Product"], notice: ["تعليمات", "Instruction"], noticeTitle: ["تعليمات وتحديثات", "Instruction / update"],
  attach: ["إرفاق", "Attach"], emoji: ["إيموجي", "Emoji"], record: ["تسجيل رسالة صوتية", "Record a voice message"],
  cancel: ["إلغاء", "Cancel"], close: ["إغلاق", "Close"], more: ["خيارات", "Options"], down: ["آخر الرسائل", "Latest messages"],
  unreadHere: ["رسائل غير مقروءة", "Unread messages"], searchIn: ["بحث في المحادثة", "Search this chat"],
  starredList: ["الرسائل المميزة", "Starred messages"], noResults: ["لا توجد نتائج", "No results"],
  pin: ["تثبيت", "Pin"], unpin: ["إلغاء التثبيت", "Unpin"], mute: ["كتم", "Mute"], unmute: ["إلغاء الكتم", "Unmute"],
  archive: ["أرشفة", "Archive"], unarchive: ["إلغاء الأرشفة", "Unarchive"], archived: ["الأرشيف", "Archived"],
  members: ["الأعضاء", "Members"], you: ["أنت", "You"], to: ["إعادة توجيه إلى", "Forward to"], sentTo: ["تم الإرسال", "Forwarded"],
  needNet: ["الصور والصوت تحتاج اتصالاً بالإنترنت", "Photos and voice need a connection"],
  noMic: ["تعذر الوصول إلى الميكروفون", "Microphone is not available"], badImage: ["تعذر قراءة الصورة", "Could not read the picture"],
  failedAction: ["تعذر تنفيذ العملية", "That did not work"], editing: ["تعديل الرسالة", "Editing message"],
} as const;
export const s = (locale: Locale, key: keyof typeof STRINGS) => STRINGS[key][locale === "ar" ? 0 : 1];

export function preview(locale: Locale, type: string | null, body: string | null) {
  if (type === "image") return `📷 ${body || s(locale, "photo")}`;
  if (type === "audio") return `🎤 ${s(locale, "voice")}`;
  if (type === "product") return t(locale, "chat_item");
  return body ?? "";
}

export async function compressImage(file: File) {
  const bitmap = await createImageBitmap(file);
  let side = 1280, quality = 0.74;
  for (;;) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.length < 900_000 || side <= 640) {
      return { url, file: { data: url.split(",")[1], mime: "image/jpeg", width: canvas.width, height: canvas.height } };
    }
    side = Math.round(side * 0.8); quality -= 0.06;
  }
}
