/** Latin brand names as an Arabic reader says them. This is transliteration, not translation: the
    brand stays the brand, only its script changes, so a receipt reads in Arabic without inventing
    a name the manufacturer never used. */
const DIGRAPHS: [RegExp, string][] = [
  [/sch/g, "ش"], [/sh/g, "ش"], [/ch/g, "تش"], [/th/g, "ث"], [/kh/g, "خ"], [/gh/g, "غ"],
  [/ph/g, "ف"], [/ck/g, "ك"], [/oo/g, "و"], [/ee/g, "ي"], [/ea/g, "ي"], [/ou/g, "و"],
  [/ai/g, "ي"], [/ay/g, "ي"], [/ey/g, "ي"], [/qu/g, "كو"], [/x/g, "كس"],
];
const SINGLE: Record<string, string> = {
  a: "ا", b: "ب", d: "د", e: "ي", f: "ف", g: "ج", h: "ه", i: "ي", j: "ج", k: "ك",
  l: "ل", m: "م", n: "ن", o: "و", p: "ب", q: "ق", r: "ر", s: "س", t: "ت", u: "و",
  v: "ف", w: "و", y: "ي", z: "ز",
};
const LETTER_NAMES: Record<string, string> = { c: "سي", b: "بي", d: "دي", g: "جي", p: "بي", t: "تي", v: "في" };

export function translitWord(word: string): string {
  const w = word.toLowerCase().trim();
  if (!w) return "";
  // A lone letter is the brand's second word (vitacid c): it is spoken, not spelled.
  if (w.length === 1) return LETTER_NAMES[w] ?? SINGLE[w] ?? w;
  let s = w;
  for (const [re, ar] of DIGRAPHS) s = s.replace(re, ar);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "c") {
      const next = s[i + 1] ?? "";
      out += "iey".includes(next) ? "س" : "ك";
      continue;
    }
    out += SINGLE[ch] ?? (/[\u0600-\u06FF]/.test(ch) ? ch : "");
  }
  // A doubled letter is written once in Arabic.
  return out.replace(/(.)\1+/g, "$1");
}

export function translitBrand(text: string): string {
  return text.split(/\s+/).map(translitWord).filter(Boolean).join(" ").trim();
}
