/** A catalogue line arrives as one string that often carries the Arabic name and the Latin name
    together, sometimes with the Latin name written twice. The receipt and the cart show the Arabic
    name first and the Latin name small beneath it, and never the same text twice. */
export function splitName(raw: string): { primary: string; secondary?: string } {
  const t = (raw ?? "").trim().replace(/\s+/g, " ");
  if (!t) return { primary: "" };
  const i = t.search(/[A-Za-z]/);
  if (i > 0) {
    const ar = t.slice(0, i).trim();
    const en = dedupe(t.slice(i).trim());
    return { primary: ar || en, secondary: en && en !== ar ? en : undefined };
  }
  const en = dedupe(t);
  return { primary: en, secondary: undefined };
}

/** "beta 10% solution 100ml beta 10% solution 100ml" is one name written twice. */
function dedupe(s: string): string {
  const t = s.trim();
  const half = Math.floor(t.length / 2);
  for (const cut of [half, Math.ceil(t.length / 2)]) {
    const a = t.slice(0, cut).trim();
    const b = t.slice(cut).trim();
    if (a && a.toLowerCase() === b.toLowerCase()) return a;
  }
  return t;
}
