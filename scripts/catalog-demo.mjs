/**
 * The demo shelf: one list, used by the seed and by the tidy pass, so a name is
 * corrected in one place and both the fresh database and the running one agree.
 * These are real medicines and packs a pharmacy in Egypt stocks; the prices, the
 * barcodes, the batch numbers and the stock on hand are demo values, labelled as
 * such in CONTENT_NEEDS.md. They are not a price list and not clinical guidance.
 */
export const items = [
  ["أموكسيسيلين 500 مجم كبسولات", "Amoxicillin 500mg capsules", "AMX500", 68, 42, 2, "كبسولات", "علبة 16 كبسولة"],
  ["باراسيتامول 500 مجم أقراص", "Paracetamol 500mg tablets", "PCM500", 25, 14, 5, "أقراص", "علبة 20 قرص"],
  ["أوجمنتين 1 جم أقراص", "Augmentin 1g tablets", "AUG1G", 165, 120, 2, "أقراص", "علبة 14 قرص"],
  ["كونجستال أقراص", "Congestal tablets", "CNG", 30, 19, 4, "أقراص", "علبة 20 قرص"],
  ["فولتارين 50 مجم أقراص", "Voltaren 50mg tablets", "VLT50", 55, 36, 3, "أقراص", "علبة 20 قرص"],
  ["لوسك 20 مجم كبسولات", "Losec 20mg capsules", "LSC20", 140, 98, 2, "كبسولات", "علبة 14 كبسولة"],
  ["جلوكوفاج 500 مجم أقراص", "Glucophage 500mg tablets", "GLP500", 45, 29, 4, "أقراص", "علبة 30 قرص"],
  ["زيرتك 10 مجم أقراص", "Zyrtec 10mg tablets", "ZRT10", 60, 40, 3, "أقراص", "علبة 20 قرص"],
  ["كلاريتين 10 مجم أقراص", "Claritine 10mg tablets", "CLR10", 58, 38, 3, "أقراص", "علبة 20 قرص"],
  ["فنتولين بخاخ 100 ميكروجرام", "Ventolin inhaler 100mcg", "VNT100", 95, 66, 2, "بخاخ", "عبوة 200 جرعة"],
  ["بيتادين غرغرة 120 مل", "Betadine gargle 120ml", "BTD120", 72, 48, 2, "غرغرة", "زجاجة 120 مل"],
  ["إيبوبروفين 400 مجم أقراص", "Ibuprofen 400mg tablets", "IBU400", 40, 26, 2, "أقراص", "علبة 20 قرص"],
  ["سيبروفلوكساسين 500 مجم أقراص", "Ciprofloxacin 500mg tablets", "CIP500", 78, 52, 2, "أقراص", "علبة 10 أقراص"],
  ["فيتامين د 50000 وحدة دولية كبسولات", "Vitamin D 50000 IU capsules", "VD50K", 100, 70, 3, "كبسولات", "علبة 30 كبسولة"],
  ["فيروجلوبين كبسولات", "Feroglobin capsules", "FRG", 130, 92, 2, "كبسولات", "علبة 30 كبسولة"],
  ["سنتروم أقراص متعددة الفيتامينات", "Centrum multivitamin tablets", "CTR", 210, 150, 2, "أقراص", "علبة 30 قرص"],
  ["أوميجا 3 كبسولات 1000 مجم", "Omega 3 1000mg capsules", "OMG3", 180, 128, 2, "كبسولات", "علبة 30 كبسولة"],
  ["بانتوبيزول 40 مجم أقراص", "Pantoprazole 40mg tablets", "PNT40", 96, 68, 2, "أقراص", "علبة 14 قرص"],
  ["ميتفورمين 850 مجم أقراص", "Metformin 850mg tablets", "MTF850", 48, 32, 3, "أقراص", "علبة 30 قرص"],
  ["أموكسيل 250 مجم شراب 100 مل", "Amoxil 250mg syrup 100ml", "AMX250S", 62, 42, 2, "شراب", "زجاجة 100 مل"],
  ["بروفين شراب للأطفال 100 مل", "Brufen syrup for children 100ml", "BRF100", 54, 36, 3, "شراب", "زجاجة 100 مل"],
  ["كريم بيتاميثازون 30 جم", "Betamethasone cream 30g", "BTM30", 40, 26, 3, "كريم", "أنبوب 30 جم"],
  ["محلول معالجة الجفاف 500 مل", "Oral rehydration solution 500ml", "ORS500", 18, 10, 6, "محلول", "زجاجة 500 مل"],
  ["شاش طبي معقم 10 سم", "Sterile gauze 10cm", "GSZ10", 22, 12, 8, "شاش", "عبوة 10 قطع"],
  ["قفازات طبية مقاس متوسط", "Medical gloves medium", "GLV-M", 85, 58, 6, "قفازات", "علبة 100 قفاز"],
  ["سرنجات 5 مل معقمة", "Sterile syringes 5ml", "SRG5", 35, 20, 10, "سرنجات", "علبة 100 سرنجة"],
  ["كمامات طبية 3 طبقات", "Medical masks 3-ply", "MSK3", 45, 28, 10, "كمامات", "علبة 50 كمامة"],
  ["مطهر أسطح 1 لتر", "Surface disinfectant 1L", "DSN1L", 65, 44, 4, "مطهر", "زجاجة 1 لتر"],
];

export const categories = {'AMX500': 'مضادات حيوية', 'AUG1G': 'مضادات حيوية', 'CIP500': 'مضادات حيوية', 'AMX250S': 'مضادات حيوية', 'PCM500': 'مسكنات وخوافض حرارة', 'CNG': 'أدوية برد', 'VLT50': 'مسكنات وخوافض حرارة', 'BRF100': 'مسكنات وخوافض حرارة', 'LSC20': 'الجهاز الهضمي', 'PNT40': 'الجهاز الهضمي', 'GLP500': 'الجهاز الهضمي', 'MTF850': 'الجهاز الهضمي', 'ORS500': 'الجهاز الهضمي', 'ZRT10': 'حساسية', 'CLR10': 'حساسية', 'VNT100': 'جهاز تنفسي', 'BTD120': 'عناية ومطهرات', 'DSN1L': 'عناية ومطهرات', 'IBU400': 'مسكنات وخوافض حرارة', 'VD50K': 'فيتامينات ومكملات', 'FRG': 'فيتامينات ومكملات', 'CTR': 'فيتامينات ومكملات', 'OMG3': 'فيتامينات ومكملات', 'BTM30': 'عناية ومطهرات', 'GSZ10': 'مستلزمات طبية', 'GLV-M': 'مستلزمات طبية', 'SRG5': 'مستلزمات طبية', 'MSK3': 'مستلزمات طبية'};
export const favourites = new Set(['SRG5', 'VD50K', 'ZRT10', 'PCM500', 'BTD120', 'ORS500', 'VNT100', 'CNG', 'GLP500', 'AMX500']);
export const suppliers = ["ابن سينا فارما", "المتحدة للأدوية", "فارما أوفرسيز", "الأهرام للأدوية"];

/** EAN-13 check digit, so a scanner accepts the code. */
export function ean13(body) {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  return body + String((10 - (sum % 10)) % 10);
}

/** A 13-digit EAN-13: twelve digits of body, the last one the check digit. */
export function demoBarcode(index) {
  const body = `62${String(1000000000 + index * 137).slice(0, 10)}`;
  return ean13(body);
}
