/**
 * One clock for the whole app. The server and the browser must print the same
 * string for the same instant, or the page re-renders on hydration and the number
 * the user sees changes under them. Everything is rendered in the shop's timezone
 * with Western digits, which also keeps an Arabic page from reversing a time.
 */
const TZ = "Africa/Cairo";

const stamp = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false,
});
const day = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

function collect(fmt: Intl.DateTimeFormat, value: Date) {
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(value)) if (p.type !== "literal") out[p.type] = p.value;
  return out;
}

export function fmtDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const p = collect(stamp, d);
  // Day first, the same order as every other date, and wrapped so RTL cannot flip it.
  return `\u2066${p.day}/${p.month}/${p.year} ${p.hour === "24" ? "00" : p.hour}:${p.minute}\u2069`;
}

export function fmtDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const p = collect(day, d);
  // Day first, the way a date is read here, in both languages.
  return `${p.day}/${p.month}/${p.year}`;
}

/** The value a date input submits: ISO, whatever the screen shows. */
export function isoDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  const p = collect(day, d);
  return `${p.year}-${p.month}-${p.day}`;
}

// The branch clock as a cashier reads it: 12-hour, Latin digits, Cairo time, "7:30 PM".
export function fmtClock12(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit", hour12: true,
  }).format(d).replace(/\u202f/g, " ");
}

export function fmtTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const p = collect(clock, d);
  return `${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}
