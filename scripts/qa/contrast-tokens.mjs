/**
 * Contrast of the token pairs the whole app draws with, in both themes.
 * A pair below AA (4.5:1) is a design bug, not a judgement call.
 *   node scripts/qa/contrast-tokens.mjs
 */
const themes = {
  light: { bg: [246,245,241], surface: [255,255,255], surface2: [249,249,247], ink: [13,27,30], muted: [88,101,104], accent: [18,130,104], accentInk: [255,255,255], warn: [180,83,9], danger: [190,30,45], offline: [146,64,14] },
  dark: { bg: [12,17,19], surface: [21,27,30], surface2: [26,33,37], ink: [234,241,241], muted: [156,169,172], accent: [52,199,158], accentInk: [6,20,17], warn: [245,176,65], danger: [248,113,113], offline: [245,176,65] },
};
const lum = ([r,g,b]) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return Number(((l1 + 0.05) / (l2 + 0.05)).toFixed(2));
};
let worst = { name: "", value: 99 };
const rows = [];
for (const [theme, t] of Object.entries(themes)) {
  const pairs = [
    ["ink on bg", t.ink, t.bg], ["ink on surface", t.ink, t.surface], ["ink on surface-2", t.ink, t.surface2],
    ["muted on bg", t.muted, t.bg], ["muted on surface", t.muted, t.surface], ["muted on surface-2", t.muted, t.surface2],
    ["accent-ink on accent", t.accentInk, t.accent], ["accent on surface", t.accent, t.surface],
    ["warn on surface", t.warn, t.surface], ["danger on surface", t.danger, t.surface], ["offline on surface", t.offline, t.surface],
  ];
  for (const [name, fg, bg] of pairs) {
    const r = ratio(fg, bg);
    rows.push(`${theme}: ${name} ${r}`);
    if (r < worst.value) worst = { name: `${theme}: ${name}`, value: r };
  }
}
console.log(rows.join("\n"));
console.log(`\nlowest: ${worst.name} at ${worst.value}:1 ${worst.value >= 4.5 ? "(passes AA)" : "(FAILS AA)"}`);
process.exit(worst.value >= 4.5 ? 0 : 1);
