/**
 * One clock for the whole app. The server and the browser must print the same
 * string for the same instant, or the page re-renders on hydration and the number
 * the user sees changes under them. Everything is rendered in the shop's timezone
 * with Western digits, which also keeps an Arabic page from reversing a time.
 *
 * The timezone and the order of a date's parts are the owner's own settings, held
 * under `shop_profile.basics`. They are published to the browser before paint (the
 * layout writes them), so a date printed on the server and the same date printed
 * after hydration read identically - exactly as the shop's currency does.
 */
export type DatePrefs = { timezone: string; format: "dmy" | "mdy" | "ymd" };

export const DATE_PREFS_DEFAULT: DatePrefs = { timezone: "Africa/Cairo", format: "dmy" };

/** The server's copy, set once per request from the stored settings before anything renders. */
let stored: DatePrefs = DATE_PREFS_DEFAULT;

function cleanTz(raw: unknown): string {
  const v = typeof raw === "string" ? raw.trim().slice(0, 60) : "";
  if (!v) return DATE_PREFS_DEFAULT.timezone;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: v });
    return v;
  } catch {
    return DATE_PREFS_DEFAULT.timezone;
  }
}

export function cleanDatePrefs(raw: unknown): DatePrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    timezone: cleanTz(r.timezone),
    format: r.format === "mdy" || r.format === "ymd" ? r.format : "dmy",
  };
}

export function setDatePrefs(raw: unknown): void {
  stored = cleanDatePrefs(raw);
}

/** A zone name is real only if the platform can format in it; the settings screen asks this before
    it saves, so a typo is refused in a sentence instead of quietly falling back to Cairo. */
export function isRealTimeZone(raw: unknown): boolean {
  const v = typeof raw === "string" ? raw.trim() : "";
  if (!v) return false;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: v });
    return true;
  } catch {
    return false;
  }
}

export function activeDatePrefs(): DatePrefs {
  if (typeof window !== "undefined") {
    const w = (window as unknown as { __pharmaBasics?: unknown }).__pharmaBasics;
    if (w && typeof w === "object") return cleanDatePrefs(w);
  }
  return stored;
}

/** Formatters are expensive to build and every screen prints many dates, so each zone keeps one. */
const stamps = new Map<string, Intl.DateTimeFormat>();
const days = new Map<string, Intl.DateTimeFormat>();
const clocks = new Map<string, Intl.DateTimeFormat>();

function stamp(tz: string) {
  let f = stamps.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    });
    stamps.set(tz, f);
  }
  return f;
}
function dayFmt(tz: string) {
  let f = days.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    days.set(tz, f);
  }
  return f;
}
function clockFmt(tz: string) {
  let f = clocks.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
    clocks.set(tz, f);
  }
  return f;
}

function collect(fmt: Intl.DateTimeFormat, value: Date) {
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(value)) if (p.type !== "literal") out[p.type] = p.value;
  return out;
}

/** The date in the order the shop reads it: day first by default, month first or year first if he
    chose it. The parts are always Western digits, wrapped so RTL cannot flip the sequence. */
function dateIn(p: Record<string, string>, format: DatePrefs["format"]): string {
  if (format === "mdy") return `${p.month}/${p.day}/${p.year}`;
  if (format === "ymd") return `${p.year}/${p.month}/${p.day}`;
  return `${p.day}/${p.month}/${p.year}`;
}

export function fmtDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const prefs = activeDatePrefs();
  const p = collect(stamp(prefs.timezone), d);
  return `\u2066${dateIn(p, prefs.format)} ${p.hour === "24" ? "00" : p.hour}:${p.minute}\u2069`;
}

export function fmtDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const prefs = activeDatePrefs();
  const p = collect(dayFmt(prefs.timezone), d);
  return dateIn(p, prefs.format);
}

/** The value a date input submits: ISO, whatever the screen shows. */
export function isoDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  const p = collect(dayFmt(activeDatePrefs().timezone), d);
  return `${p.year}-${p.month}-${p.day}`;
}

// The branch clock as a cashier reads it: 12-hour, Latin digits, the shop's zone, "7:30 PM".
export function fmtClock12(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: activeDatePrefs().timezone, hour: "numeric", minute: "2-digit", hour12: true,
  }).format(d).replace(/\u202f/g, " ");
}

export function fmtTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const p = collect(clockFmt(activeDatePrefs().timezone), d);
  return `${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}
