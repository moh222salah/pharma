/** The imported catalogue carries 67 group names from the supplier's price log. The shelf shows
    the thirteen top-level categories the shop actually works with, and the imported group stays
    available as a secondary filter inside whichever top-level it belongs to. Anything the map does
    not know lands in «أخرى» rather than disappearing from the shelf. */
export const TOP_CATEGORIES = [
  "عام", "أدوية مضاد حيوي", "أدوية الضغط", "مضادات الالتهاب", "أدوية السكر",
  "أدوية قرحة المعدة", "أدوية الصدر", "فيتامينات ومكملات", "مستحضرات تجميل",
  "أدوات ومستلزمات", "الأم والطفل", "تغذية", "أخرى",
] as const;

export type TopCategory = (typeof TOP_CATEGORIES)[number];

const RULES: [RegExp, TopCategory][] = [
  [/مضاد حيوي|مضادات حيوية|بنسلين|سيفالوسبورين|ماكروليد/i, "أدوية مضاد حيوي"],
  [/الضغط|القلب|الشرايين|الكوليسترول/i, "أدوية الضغط"],
  [/التهاب|مسكّن|مسكن|خافض|روماتيزم|العضلات|المفاصل/i, "مضادات الالتهاب"],
  [/السكر|الأنسولين|الانسولين/i, "أدوية السكر"],
  [/قرحة|المعدة|القولون|الهضم|المرارة|الغثيان|القيء/i, "أدوية قرحة المعدة"],
  [/الصدر|التنفس|الكحة|الحساسية|الأنف|الانف|الجيوب|الربو/i, "أدوية الصدر"],
  [/فيتامين|حديد|انيميا|الأنيميا|مكمل|زنك|كالسيوم|معادن/i, "فيتامينات ومكملات"],
  [/تجميل|بشرة|شعر|عناية|واقي|شمس|مكياج|عطر/i, "مستحضرات تجميل"],
  [/أدوات|ادوات|مستلزمات|شاش|قطن|سرنج|كمام|جهاز|قياس/i, "أدوات ومستلزمات"],
  [/الأم|الام|الطفل|رضع|حفاض|حليب أطفال|الحوامل/i, "الأم والطفل"],
  [/تغذية|غذاء|بروتين|أعشاب|اعشاب|شاي|عسل/i, "تغذية"],
];

export function topCategory(group: string | null | undefined): TopCategory {
  const g = (group ?? "").trim();
  if (!g || g === "عام") return "عام";
  const hit = RULES.find(([re]) => re.test(g));
  return hit ? hit[1] : "أخرى";
}
