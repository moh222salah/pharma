/** The shop's own colour, in one place. The accent is stored as a hex string because that is what
    a picker hands back, and it is published to the page as the three numbers the stylesheet already
    reads (`--accent: 52 90 174`), so a change retints every screen that uses the token - buttons,
    links, chips, the till band - rather than one hardcoded class. */
export type Theme = { accent: string };

export const THEME_DEFAULT: Theme = { accent: "#345aae" };

export const ACCENT_PRESETS: { name_ar: string; name_en: string; hex: string }[] = [
  { name_ar: "أزرق", name_en: "Blue", hex: "#345aae" },
  { name_ar: "نيلي", name_en: "Indigo", hex: "#4f46b8" },
  { name_ar: "أخضر مزرق", name_en: "Teal", hex: "#0f7d75" },
  { name_ar: "بنفسجي", name_en: "Violet", hex: "#6b3fa0" },
  { name_ar: "نحاسي", name_en: "Copper", hex: "#9a5b32" },
  { name_ar: "حبري", name_en: "Ink", hex: "#1f2937" },
];

export function isHex(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function themeFrom(raw: unknown): Theme {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const accent = typeof r.accent === "string" ? r.accent.trim().toLowerCase() : "";
  return { accent: isHex(accent) ? accent : THEME_DEFAULT.accent };
}

/** "#345aae" -> "52 90 174": the triplet form the stylesheet's tokens use. */
export function hexTriplet(hex: string): string {
  const h = isHex(hex) ? hex.slice(1) : THEME_DEFAULT.accent.slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(" ");
}

/** A darker and a darker-still step of the same hue, for hover and press, so the three accent
    tokens always move together and a new colour never leaves the old one behind on a button. */
export function accentScale(hex: string): { accent: string; hover: string; press: string } {
  const base = hexTriplet(hex).split(" ").map(Number);
  const shade = (k: number) => base.map((n) => Math.max(0, Math.round(n * k))).join(" ");
  return { accent: base.join(" "), hover: shade(0.86), press: shade(0.7) };
}

/** The stylesheet the page carries when the shop has chosen a colour. Empty when it has not, so a
    default shop loads exactly the CSS it always did. */
export function themeCss(theme: Theme): string {
  if (!isHex(theme.accent) || theme.accent === THEME_DEFAULT.accent) return "";
  const s = accentScale(theme.accent);
  return `:root{--accent:${s.accent};--accent-hover:${s.hover};--accent-press:${s.press};}`;
}
