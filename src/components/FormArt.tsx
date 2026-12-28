/** Original pack drawings, one per dosage form, so a shelf is recognised before it is read. */

const FORMS: [RegExp, Form][] = [
  [/بخاخ|ايروسول|inhaler|spray|aerosol/i, "inhaler"],
  [/حقن|سرنج|syring|ampoule|أمبول|امبول|فيال|vial|مصل|اقلام|أقلام|pens?\b|\bamps?\b/i, "syringe"],
  [/نقط|قطرة|قطرات|drop/i, "drops"],
  [/شراب|محلول|غرغرة|مطهر|غسول|معلق|لوشن|شامبو|دوش|زيت|syrup|solution|suspension|gargle|antiseptic|lotion|shampoo|oil|douche/i, "bottle"],
  [/كبسول|capsule/i, "capsule"],
  [/أقراص|اقراص|قرص|tablet|\btabs?\b|\bf\.c\.|افلام|أفلام|film|استحلاب|lozenge/i, "tablet"],
  [/كريم|مرهم|دهان|جل\b|cream|ointment|gel\b|بسيس|باستي|paste/i, "tube"],
  [/لبوس|تحاميل|اقماع|أقماع|suppos/i, "box"],
  [/أكياس|اكياس|sachet|packet/i, "box"],
  [/بودرة|بودر|باودر|powder|حبيبات|granule|لبن|milk|صابون|soap/i, "box"],
  [/كمام|شاش|بلاستر|قطن|mask|gauze|plaster|cotton|bandage|جهاز|monitor|thermo/i, "care"],
];

type Form = "capsule" | "tablet" | "bottle" | "inhaler" | "syringe" | "tube" | "drops" | "care" | "box";

const HUE: Record<Form, number> = { capsule: 262, tablet: 199, bottle: 28, inhaler: 214, syringe: 340, tube: 292, drops: 186, care: 158, box: 165 };

const ART: Record<Form, React.ReactNode> = {
  capsule: <g transform="rotate(-40 24 24)"><rect x="8" y="17" width="32" height="14" rx="7" fill="#fff" /><path d="M24 17h9a7 7 0 010 14h-9z" fill="currentColor" /><path d="M13 21h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".35" /></g>,
  /* One tablet, seen slightly from above: a round white face sitting on a solid rim, with a soft
     shine along the top edge. The old drawing was a circle crossed by a line, which at tile size
     read as a broken pill. */
  tablet: <g transform="rotate(-12 24 24)"><circle cx="24" cy="26.3" r="13.2" fill="currentColor" /><circle cx="24" cy="23.2" r="13.2" fill="#fff" /><path d="M14.6 18.7a11 11 0 017-4.7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".3" fill="none" /></g>,
  bottle: <><rect x="18" y="6" width="12" height="7" rx="2" fill="currentColor" /><path d="M17 13h14l3 6v20a3 3 0 01-3 3H17a3 3 0 01-3-3V19z" fill="#fff" /><rect x="14" y="23" width="20" height="12" fill="currentColor" opacity=".85" /><path d="M19 27h10M19 31h6" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></>,
  inhaler: <><rect x="19" y="6" width="11" height="16" rx="3" fill="#fff" /><path d="M16 18h16v14h7v9H24a8 8 0 01-8-8z" fill="currentColor" /><rect x="39" y="32" width="3" height="9" rx="1.500" fill="#fff" /></>,
  syringe: <g transform="rotate(45 24 24)"><rect x="19" y="11" width="10" height="24" rx="2" fill="#fff" /><rect x="19" y="23" width="10" height="12" fill="currentColor" opacity=".7" /><path d="M24 35v9M24 11V4M18 4h12M16 12h16" stroke="currentColor" strokeWidth="2.500" strokeLinecap="round" /></g>,
  tube: <><path d="M15 8h18l-3 28H18z" fill="#fff" /><rect x="14" y="6" width="20" height="4" rx="1" fill="currentColor" /><rect x="18" y="36" width="12" height="6" rx="2" fill="currentColor" /><path d="M20 19h8M20 24h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".6" /></>,
  drops: <><path d="M24 7c7 9 12 15 12 22a12 12 0 01-24 0c0-7 5-13 12-22z" fill="#fff" /><path d="M18 30a6 6 0 006 6" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" /></>,
  care: <><rect x="8" y="13" width="32" height="26" rx="5" fill="#fff" /><path d="M18 13v-3a2 2 0 012-2h8a2 2 0 012 2v3" stroke="#fff" strokeWidth="3" fill="none" /><path d="M14 22h20M14 29h20" stroke="currentColor" strokeWidth="3.500" strokeLinecap="round" /></>,
  box: <><path d="M9 16l15-8 15 8v17l-15 8-15-8z" fill="#fff" /><path d="M9 16l15 8 15-8M24 24v17" stroke="currentColor" strokeWidth="2" fill="none" /></>,
};

export function formOf(...names: (string | null | undefined)[]): Form {
  const text = names.filter(Boolean).join(" ");
  return FORMS.find(([re]) => re.test(text))?.[1] ?? "box";
}

/** The cover word on a tile: the dosage form when the name says one, the category when it does
    not, and never a generic «صنف» repeated down the shelf. */
export function coverWord(names: (string | null | undefined)[], category: string | null | undefined, form: string | null | undefined) {
  const text = names.filter(Boolean).join(" ");
  const hit = FORMS.find(([re]) => re.test(text))?.[1];
  if (hit && hit !== "box") return { key: hit, label: null as string | null };
  if (form && form !== "مستحضر" && form !== "صنف") return { key: "box", label: form };
  const c = (category ?? "").trim();
  if (c && c !== "عام") return { key: "box", label: c.replace(/^ادوية\s*/, "") };
  // Nothing about the item names a form and the category is the catch-all: say what the record
  // says (مستحضر) rather than printing «صنف» on a tile, which reads as missing data.
  return { key: hit ?? "box", label: "مستحضر" };
}

export function formHue(...names: (string | null | undefined)[]) {
  return HUE[formOf(...names)];
}

export function FormArt({ names, className = "h-10 w-10" }: { names: (string | null | undefined)[]; className?: string }) {
  const form = formOf(...names);
  return (
    <span className={`form-art ${className}`} style={{ "--h": HUE[form] } as React.CSSProperties} aria-hidden>
      <svg viewBox="0 0 48 48" className="h-[78%] w-[78%]">{ART[form]}</svg>
    </span>
  );
}
