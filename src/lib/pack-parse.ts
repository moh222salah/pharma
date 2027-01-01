/**
 * Reading a medicine pack.
 *
 * An Egyptian pharmacy pack is printed in Arabic and English, and no open product database carries
 * it: the barcode gets the shop nothing. What the pack itself says is the source, so this turns the
 * text read off the carton into the fields the add-item form can hold. Every field it fills carries
 * the pack as its source; a field the print does not show stays empty rather than being guessed.
 */

export type PackField = { value: string; confident: boolean };
/** One printed line as the reader saw it, with how tall its letters were. */
export type OcrLine = { text: string; height: number };

export type PackRead = {
  text: string;
  fields: Record<string, PackField>;
  /** Lines the reader could not place, kept so the shop can see what was on the pack. */
  extra: string[];
};

const TASHKEEL = /[\u064B-\u0652\u0670\u0640]/g;
const AR_DIGITS: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

/** Arabic letters that printers and OCR both blur into each other, plus Latin digits. */
export function normalizeLine(s: string): string {
  return s
    .replace(TASHKEEL, "")
    .replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d] ?? d)
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[«»"'`ـ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const FORMS: [RegExp, string][] = [
  [/اقراص|أقراص|تابلت|tablet/i, "أقراص"],
  [/كبسول|capsule/i, "كبسولات"],
  [/شراب|سيرب|syrup|suspension|معلق/i, "شراب"],
  [/قطره|قطرة|drop/i, "قطرة"],
  [/مرهم|كريم|ointment|cream/i, "مرهم"],
  [/لبوس|تحاميل|suppositor/i, "لبوس"],
  [/امبول|امبول|فيال|ampoule|vial|injection|حقن/i, "أمبول"],
  [/بخاخ|spray/i, "بخاخ"],
  [/فوار|sachet|اكياس|أكياس/i, "أكياس"],
  [/غسول|lotion|gel|جل/i, "جل"],
];

const ARABIC = /[\u0600-\u06FF]/;
const LATIN = /[A-Za-z]/;

function arabicRatio(s: string): number {
  const letters = s.replace(/[^\u0600-\u06FFA-Za-z]/g, "");
  if (!letters) return 0;
  const ar = (s.match(/[\u0600-\u06FF]/g) ?? []).length;
  return ar / letters.length;
}

/** A line that is a price sticker, an app label, a warning header, or a bare number is not the name. */
const NOISE = [
  "سعر", "جنيه", "البيع", "الشراء", "باركود", "الكاميرا", "ادخال", "يدويا", "المخزون",
  "دواعي", "الاستعمال", "الجرعه", "النشره", "يحفظ", "التسجيل", "انتاج", "لصالح", "العبور",
  "تاريخ", "الصلاحيه", "العبوه", "المنتج", "الصنف", "اضف", "بحث",
  "المحتويات", "محتويات", "العبوه", "التركيب", "الماده", "الفعاله",
];

function isNoise(line: string): boolean {
  const n = normalizeLine(line);
  if (n.length < 3) return true;
  if (NOISE.some((w) => n.includes(w))) return true;
  return false;
}

/** Marks and stray punctuation a text reader leaves behind are not part of the print. */
export function clean(s: string): string {
  return s
    .replace(/[\u200e\u200f\u061c\u202a-\u202e]/g, "")
    .replace(/[|\[\]{}<>_~^]/g, " ")
    .replace(/[\u0600-\u06FF]*\d[\u0600-\u06FF]*/g, (m) => (/\d{2,}/.test(m) ? m : m.replace(/\d/g, " ")))
    .replace(/\s+/g, " ")
    .trim();
}

const arabicLetters = (s: string) => (s.match(/[\u0621-\u064A]/g) ?? []).length;
const latinLetters = (s: string) => (s.match(/[A-Za-z]/g) ?? []).length;

/** A trade name is Arabic words and nothing else. Anything the reader garbled stays out. */
function goodArabicName(s: string): boolean {
  const n = clean(s);
  if (!n) return false;
  if (arabicLetters(n) < 4) return false;
  if (/\d/.test(n)) return false;
  if (arabicRatio(n) < 0.9) return false;
  const words = n.split(" ").filter(Boolean);
  if (words.length > 5) return false;
  if (isNoise(n)) return false;
  if (!words.some((w) => w.length >= 5)) return false;
  // "امود مود": one word sitting inside another is the reader stuttering over a logo, not a name.
  if (words.some((a) => words.some((b) => a !== b && a.includes(b)))) return false;
  return true;
}

function goodLatinName(s: string): boolean {
  const n = clean(s);
  if (latinLetters(n) < 3) return false;
  if (/\d{3,}/.test(n)) return false;
  if (arabicLetters(n) > 0) return false;
  if (n.split(/\s+/).length > 6) return false;
  if (!/^[A-Za-z0-9 .&'()+-]+$/.test(n)) return false;
  // "et ee ot" is the reader guessing at a logo: a printed name has at least one real word.
  const words = n.split(/\s+/).filter(Boolean);
  if (!words.some((word) => word.replace(/[^A-Za-z]/g, "").length >= 4)) return false;
  if (!words.some((word) => /^[A-Z]/.test(word))) return false;
  if (words.some((word) => word.length < 3)) return false;
  return true;
}

/** The trade name: the most name-like Arabic line on the pack, taken from the top half. */
const HEADING = /^(المحتويات|دواعي|دواعى|الجرعه|الجرعة|يحفظ|رقم التسجيل|انتاج|إنتاج|لصالح|العنوان|الاستعمال)/;

function pickName(lines: string[]): string {
  // Everything from the first printed heading down is the leaflet, not the name.
  const bare = (l: string) => normalizeLine(l).replace(/^[^\u0621-\u064A]+/, "");
  const firstHeading = lines.findIndex((l) => HEADING.test(bare(l)));
  const block = firstHeading > 0 ? lines.slice(0, firstHeading) : lines;
  const half = Math.max(4, Math.ceil(block.length * 0.7));
  const scored = block.slice(0, half).map((line, i) => {
    const n = normalizeLine(line);
    const words = n.split(" ").filter(Boolean);
    let score = 0;
    if (arabicRatio(n) > 0.85) score += 3;
    if (words.length >= 1 && words.length <= 4) score += 2;
    if (n.length >= 4 && n.length <= 26) score += 2;
    if (isNoise(n)) score -= 6;
    if (HEADING.test(bare(line))) score -= 8;
    if (/[0-9]/.test(n)) score -= 1;
    if (/^(شراب|اقراص|كبسولات|مرهم|قطره|لبوس|امبول|بخاخ)$/.test(n)) score -= 4;
    // A name is words: a two-letter fragment on either side is the reader guessing at a logo.
    if (words.some((word) => word.length <= 2)) score -= 3;
    if (arabicLetters(n) < 6) score -= 3;
    score += Math.max(0, 3 - i) * 0.4;
    return { line, score, n };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored.find((c) => c.score >= 3 && goodArabicName(c.line));
  return best ? clean(best.line) : "";
}

function pickLatinName(lines: string[], arabicName: string): string {
  for (const line of lines) {
    const n = clean(line);
    if (!goodLatinName(n)) continue;
    if (/^(mg|ml|g|%|ph|e\.g\.p\.i)/i.test(n)) continue;
    if (n.length < 3 || n.length > 40) continue;
    if (normalizeLine(n).toLowerCase() === normalizeLine(arabicName).toLowerCase()) continue;
    return n;
  }
  return "";
}

function strengthOf(text: string): string {
  const m = text.match(/([0-9]+(?:[.,][0-9]+)?)\s*(مجم|ملجم|مليجرام|مج|mg|مللي|مل|ml)\b/i);
  if (!m) return "";
  const unit = m[2].toLowerCase();
  const shown = unit === "mg" || unit === "مجم" || unit === "ملجم" || unit === "مليجرام" || unit === "مج" ? "مجم" : "مل";
  return `${m[1].replace(",", ".")} ${shown}`;
}

/** The registration number with the Egyptian Drug Authority, printed as `84H/2022`. */
function registrationOf(lines: string[]): { value: string; confident: boolean } {
  for (const line of lines) {
    const n = normalizeLine(line);
    if (!/التسجيل|تسجيل/.test(n)) continue;
    const latin = n.match(/([0-9]{1,4})\s*([A-Za-z])?\s*[\/\\|]\s*([0-9]{2,4})/);
    if (latin) {
      const [, a, letter, b] = latin;
      const year = b.length === 2 ? `20${b}` : b;
      const value = `${a}${letter ? letter.toUpperCase() : ""}/${year}`;
      return { value, confident: Boolean(letter) && /^\d{1,4}[A-Z]?\/(19|20)\d{2}$/.test(value) };
    }
    const reversed = n.match(/([0-9]{4})\s*[\/\\|]\s*([0-9]{1,4})\s*([A-Za-z])?/);
    if (reversed) {
      const [, year, a, letter] = reversed;
      return { value: `${a}${letter ? letter.toUpperCase() : ""}/${year}`, confident: Boolean(letter) };
    }
  }
  return { value: "", confident: false };
}

function afterLabel(lines: string[], labels: RegExp[], stop: RegExp[]): string {
  for (let i = 0; i < lines.length; i += 1) {
    const n = normalizeLine(lines[i]);
    if (!labels.some((l) => l.test(n))) continue;
    const rest = n.replace(new RegExp(labels.map((l) => l.source).join("|")), "").replace(/^[:\s\-–]+/, "").trim();
    if (rest.length >= 3) return rest;
    for (let j = i + 1; j < Math.min(lines.length, i + 3); j += 1) {
      const next = normalizeLine(lines[j]);
      if (!next || stop.some((s) => s.test(next))) break;
      if (next.length >= 3) return next;
    }
  }
  return "";
}

/** The trade name is printed bigger than anything else on the carton, so the tallest Arabic line
 *  that is a name at all wins; a pack whose photo gave no line boxes falls back to order and shape. */
function pickNameByHeight(ocr: OcrLine[], fallback: string): string {
  const cands = ocr
    .filter((l) => goodArabicName(l.text) && l.text.trim().split(/\s+/).length <= 5)
    .sort((a, b) => b.height - a.height);
  if (!cands.length) return fallback;
  const top = cands[0];
  // Only trust the height signal when the tallest line really stands out from the rest.
  const next = cands.find((c) => c.text.trim() !== top.text.trim());
  if (next && top.height < next.height * 1.15) return fallback;
  return clean(top.text);
}

/** A value the reader stumbled over is shown, but flagged: the shop confirms it before saving. */
function shaky(value: string): boolean {
  if (/^[\d\u0660-\u0669]/.test(value)) return true;
  const arabic = arabicLetters(value);
  const latin = latinLetters(value);
  if (arabic > 0 && latin > 0) return true;
  if (/([A-Za-z])\1{2,}/.test(value)) return true;
  // Arabic words on a carton are short; a sixteen-letter run is the reader running words together.
  if ((value.match(/[\u0621-\u064A]{13,}/g) ?? []).length > 0) return true;
  return false;
}

export function parsePack(raw: string, ocrLines?: OcrLine[]): PackRead {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 1);
  const text = lines.join("\n");
  const flat = normalizeLine(text);
  const fields: Record<string, PackField> = {};

  const nameAr = pickNameByHeight(ocrLines ?? [], pickName(lines));
  if (nameAr) fields.name_ar = { value: nameAr, confident: true };
  const nameEn = pickLatinName(lines, nameAr);
  if (nameEn) fields.name_en = { value: nameEn, confident: true };

  const formHit = FORMS.find(([re]) => re.test(flat));
  if (formHit) fields.form = { value: formHit[1], confident: true };

  const strength = strengthOf(flat);
  if (strength) fields.strength = { value: strength, confident: true };

  const pack = flat.match(/([0-9]{1,4})\s*(قرص|اقراص|كبسوله|كبسولات|مل|مللي|امبول|فيال|اكياس|tablet|caps|ml)/i);
  if (pack) fields.pack_size = { value: `${pack[1]} ${pack[2]}`, confident: true };

  const registration = registrationOf(lines);
  if (registration.value) fields.registration = registration;

  // The maker is printed as a company line: "شركة … للصناعات الدوائية (E.G.P.I)". The label in
  // front of it survives the print far less often than the company words themselves.
  const makerLine = lines
    .map((l) => clean(l).replace(/^[\d\u0660-\u0669\u06F0-\u06F9\s\-–·|.]+/, ""))
    .find((l) => {
      const n = normalizeLine(l);
      if (!/شركه|شركة|company/i.test(n)) return false;
      if (arabicLetters(n) < 10) return false;
      return /(للصناعات|الصناعات|الادويه|للمستحضرات|فارما|pharma|industries|المجموعه|مجموعه)/i.test(n);
    });
  if (makerLine) {
    const value = makerLine
      .replace(/\([^)]*\)/g, " ")
      .replace(/[()\[\]]/g, " ")
      .replace(/(^|\s)[.·•\-–|,;:]+(\s|$)/g, " ")
      .replace(/^(انتاج|إنتاج|مصنع|manufactured by)\s*[:\-]?\s*/i, "")
      .replace(/\s{2,}/g, " ")
      .replace(/[\s.·•\-–|,;:]+$/, "")
      .trim();
    if (value.length >= 6) fields.manufacturer = { value: value.slice(0, 120), confident: true };
  }

  const distributor = afterLabel(lines, [/لصالح|موزع|distribut/i], [/التسجيل|العبور|انتاج|العنوان/i]);
  if (distributor && arabicLetters(distributor) >= 4) {
    fields.distributor = { value: clean(distributor).slice(0, 120), confident: true };
  }

  // Indications run for a few lines after their heading; they are read as one paragraph and cut at
  // the next heading, so the pack's own wording is what the shop sees.
  const startIdx = lines.findIndex((l) => /دواعي\s*الاستعمال|دواعى\s*الاستعمال/.test(normalizeLine(l)));
  if (startIdx >= 0) {
    const out: string[] = [];
    for (let i = startIdx; i < Math.min(lines.length, startIdx + 8); i += 1) {
      const n = normalizeLine(lines[i]);
      if (i > startIdx && /الجرعه|يحفظ|التسجيل|النشره|انتاج/.test(n)) break;
      const t = clean(lines[i]).replace(/^[\-–·•:]+/, "").trim();
      if (t.length > 2 && arabicLetters(t) >= 3) out.push(t);
    }
    const value = out.join(" · ").slice(0, 200);
    if (arabicLetters(value) >= 8) fields.indications = { value, confident: true };
  }

  const storage = lines.map(clean).filter((l) => /يحفظ/.test(normalizeLine(l)) && arabicLetters(l) >= 6)
    .join(" · ").slice(0, 160);
  if (storage) fields.storage = { value: storage, confident: true };

  const used = new Set(Object.values(fields).map((f) => normalizeLine(f.value)));
  const extra = lines
    .filter((l) => {
      const n = normalizeLine(l);
      return n.length > 8 && !used.has(n) && !isNoise(n);
    })
    .slice(0, 12);

  for (const key of Object.keys(fields)) {
    if (shaky(fields[key].value)) fields[key] = { value: fields[key].value, confident: false };
  }
  return { text, fields, extra };
}
