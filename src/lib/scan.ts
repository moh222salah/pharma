/* What a scanner hands back is text, and it is kept as text: no Number(), no padding, no invented
   zeros. A decoder will sometimes hand back a 14-digit string for a 13-digit bar, with a packaging
   zero stuck on the front; that zero is not printed on the pack, so it is not stored either. The
   test is the check digit: a leading zero is dropped only when what remains is a real GS1 number.
   The digits the shop keeps are the digits on the box. */
export function gs1Valid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  const body = digits.slice(0, -1).split("").reverse();
  for (let i = 0; i < body.length; i += 1) sum += Number(body[i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === Number(digits.slice(-1));
}

export function cleanScan(raw: unknown): string {
  let c = String(raw ?? "").replace(/[\u200e\u200f\u202a-\u202e]/g, "").trim();
  while (/^0\d{13}$/.test(c) && gs1Valid(c.slice(1))) c = c.slice(1);
  if (/^0\d{12}$/.test(c) && gs1Valid(c.slice(1))) c = c.slice(1);
  return c;
}

/** The forms of one code worth looking up, exact first. Nothing here is stored: it is a lookup,
    so a carton bar still finds its shelf item without the shelf item being renamed. */
export function scanVariants(code: string): string[] {
  const c = cleanScan(code);
  const out = [c];
  if (/^\d+$/.test(c)) {
    if (c.length === 13) out.push(`0${c}`, `00${c}`);
    if (c.length === 12) out.push(`0${c}`, `00${c}`);
  }
  return [...new Set(out)];
}

/** A code is worth acting on when it has at least four characters and no spaces inside. */
export function usableScan(code: string): boolean {
  const c = cleanScan(code);
  return c.length >= 4 && !/\s/.test(c);
}

/** A barcode of a standard GS1 length carries a check digit, and that digit is what tells a good
    read from a bad one. A wrong check digit is never quietly turned into a new item: the shop is
    asked to read the pack again, and can still choose to keep what was read. */
export function scanCheck(code: string): "ok" | "suspect" | "plain" {
  const c = cleanScan(code);
  if (!/^\d+$/.test(c)) return "plain";
  if (![8, 12, 13, 14].includes(c.length)) return "plain";
  return gs1Valid(c) ? "ok" : "suspect";
}
