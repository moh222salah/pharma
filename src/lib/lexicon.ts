/**
 * The catalogue stores its own words in Arabic: the form («شراب», «أقراص») and the supplier's
 * group name. A product's name is allowed to appear exactly as it is stored in either language —
 * that is the shop's own record — but the type under it and the category menus are the app's
 * chrome, so they must speak the reader's language. Anything with no English word yet prints
 * nothing in English rather than printing Arabic at an English reader.
 */
const EN: Record<string, string> = {
  // forms
  "أقراص": "Tablets",
  "أقراص مغلفة": "Coated tablets",
  "كبسولات": "Capsules",
  "كبسولة": "Capsule",
  "مستحضر": "Preparation",
  "شراب": "Syrup",
  "كريم": "Cream",
  "أكياس": "Sachets",
  "فيال": "Vial",
  "غسول": "Wash",
  "أمبول": "Ampoule",
  "أمبولات": "Ampoules",
  "بخاخ": "Spray",
  "قطرة": "Drops",
  "قطرة عين": "Eye drops",
  "قطرة أنف": "Nasal drops",
  "جل": "Gel",
  "مرهم": "Ointment",
  "معلق": "Suspension",
  "نقط بالفم": "Oral drops",
  "لوشن": "Lotion",
  "لبوس": "Suppository",
  "تحاميل": "Suppositories",
  "سرنجة": "Syringe",
  "بودرة": "Powder",
  "محلول": "Solution",
  "حقن": "Injection",
  "لصقات": "Patches",
  "غرغرة": "Mouthwash",
  "شامبو": "Shampoo",
  "معجون": "Toothpaste",
  "فرشاة": "Brush",
  "مطهر": "Antiseptic",
  "دهان": "Paint",
  "مرطب": "Moisturiser",
  // the thirteen shelves the till works with
  "عام": "General",
  "أدوية مضاد حيوي": "Antibiotics",
  "أدوية الضغط": "Blood pressure",
  "مضادات الالتهاب": "Anti-inflammatory",
  "أدوية السكر": "Diabetes",
  "أدوية قرحة المعدة": "Stomach ulcer",
  "أدوية الصدر": "Respiratory",
  "فيتامينات ومكملات": "Vitamins and supplements",
  "مستحضرات تجميل": "Beauty",
  "أدوات ومستلزمات": "Tools and supplies",
  "الأم والطفل": "Mother and child",
  "تغذية": "Nutrition",
  "أخرى": "Other",
  // the supplier's own groups, as they arrive in the price log
  "ادوية مضاد حيوي": "Antibiotics",
  "ادوية فيتامينات": "Vitamins",
  "ادوية الضغط": "Blood pressure",
  "ادوية البرد": "Cold and flu",
  "ادوية السكر": "Diabetes",
  "مضادات حيوية (بنسلين)": "Penicillin antibiotics",
  "مضادات الحساسية": "Antihistamines",
  "ادوية قرحة المعدة": "Stomach ulcer",
  "ادوية الحديد والانيميا": "Iron and anaemia",
  "مسكّنات وخافضات حرارة": "Pain and fever",
  "ادوية المخ": "Neurology",
  "ادوية الكوليسترول": "Cholesterol",
  "ادوية القيء والترجيع": "Nausea and vomiting",
  "ادوية مضاد فطريات": "Antifungals",
  "ادوية الكحة": "Cough",
  "مساج العظام والعضلات": "Muscle and bone rubs",
  "مضاد جلطات": "Blood thinners",
  "ادوية الاورام": "Oncology",
  "ادوية القولون": "Colon",
  "الروماتيزم": "Rheumatism",
  "الكالسيوم للعظام": "Calcium and bone",
  "ادوية حب الشباب": "Acne",
  "ادوية فيتامين بي": "Vitamin B",
  "المغص والتقلصات": "Colic and cramps",
  "ادوية مقوي للرجال": "Men's health",
  "ادوية العضلات": "Muscles",
  "ادوية مدر البول": "Diuretics",
  "ادوية الملينات": "Laxatives",
  "ادوية الحموضة": "Acidity",
  "أدوية الغدة الدرقية": "Thyroid",
  "ادوية تسريع الالتئام": "Wound healing",
  "مقويات المناعة": "Immunity",
  "المطهرات": "Antiseptics",
  "ادوية النقرس": "Gout",
  "موسع الشعب": "Bronchodilators",
  "الانتفاخ والغازات": "Bloating and gas",
  "مستلزمات طبية": "Medical supplies",
  "عرض التفاصيل وبدائل الدواء": "Details and alternatives",
  "ادوية العيون": "Eye care",
  "ادوية الانف والجيوب": "Nose and sinuses",
  "ادوية الجلدية": "Dermatology",
  "ادوية النساء": "Women's health",
  "ادوية الاطفال": "Children",
  "ادوية الاعصاب": "Nerves",
  "ادوية النفسية": "Psychiatry",
  "ادوية الغازات": "Gas",
  "ادوية الاسهال": "Diarrhoea",
  "ادوية التهابات": "Inflammation",
  "ادوية الحساسية": "Allergy",
  "ادوية السعال": "Cough",
  "ادوية الصداع": "Headache",
  "ادوية الاسنان": "Dental",
  "ادوية العظام": "Bones",
  "ادوية المفاصل": "Joints",
  "ادوية الشرايين": "Arteries",
  "ادوية القلب": "Heart",
  "ادوية التنفس": "Breathing",
  "ادوية الربو": "Asthma",
  "ادوية المعدة": "Stomach",
  "ادوية الكبد": "Liver",
  "ادوية الكلى": "Kidney",
  "ادوية المسالك": "Urinary",
  "ادوية البروستاتا": "Prostate",
  "ادوية الحديد": "Iron",
  "ادوية الكالسيوم": "Calcium",
  "ادوية الزنك": "Zinc",
  "ادوية الاعشاب": "Herbal",
  "ادوية التخسيس": "Weight loss",
  "ادوية الرياضيين": "Sports",
  "ادوية الحيوانات": "Veterinary",
  "ادوية التجميل": "Cosmetics",
};

const ARABIC = /[\u0600-\u06FF]/;

/** The word as the reader should see it, or "" when the app has no word for it in that language. */
export function bilingual(value: string | null | undefined, locale: "ar" | "en"): string {
  const v = (value ?? "").trim();
  if (!v) return "";
  if (locale === "ar") return v;
  const hit = EN[v];
  if (hit) return hit;
  return ARABIC.test(v) ? "" : v;
}

/** The first of several candidate words that this language can actually print. */
export function bilingualFirst(values: (string | null | undefined)[], locale: "ar" | "en"): string {
  for (const value of values) {
    const word = bilingual(value, locale);
    if (word) return word;
  }
  return "";
}
