# pharma — نظام نقاط بيع وإدارة مخزون للصيدليات

نظام كاشير ومخزون لصيدلية بعدة فروع، عربي أولًا من اليمين إلى اليسار، بالجنيه المصري. يعمل بلا إنترنت: البيع والمرتجعات وتقفيل الوردية تُسجَّل على الجهاز، وتُزامَن مع الخادم عند رجوع الاتصال، دون تكرار ولا بيع من رصيد غير موجود.

**النسخة الحيّة:** https://pharma-phi-three.vercel.app

## ما يفعله

- **الكاشير:** بحث بالاسم أو الباركود، أسعار لكل فرع، خصم، دفع كاش أو محفظة أو آجل، إرجاع كامل أو جزئي، طباعة إيصال 80 مم.
- **المخزون:** رصيد لكل فرع ولكل تشغيلة، تواريخ صلاحية، صرف بالأقرب انتهاءً أولًا (FEFO)، تحويل بين الفروع، جرد، إهلاك، تنبيه منخفض ونواقص.
- **الورديات:** فتح وقفل وردية لكل جهاز، عهدة نقدية، مصروفات، تقفيل بفرق مُفسَّر.
- **التقارير:** مبيعات وأرباح ومخزون وحركة أصناف، تصدير، نسخ احتياطي.
- **الحوكمة:** صلاحيات على الخادم لا في الواجهة، سجل تدقيق لكل تغيير، مستخدمو الفروع وأدوارهم.
- **التكامل:** طابور للفاتورة الإلكترونية والتتبّع الدوائي، مع تصدير تنظيمي وتدقيق.

## التشغيل محليًا

```bash
npm install
cp .env.example .env.local        # ثم املأ DATABASE_URL و SESSION_SECRET
npm run db:migrate                # ينشئ المخطط كاملًا على قاعدة فارغة
npm run db:seed                   # بيانات بداية: فرع، مستخدم مالك، أصناف
npm run dev                       # http://localhost:3000
```

قاعدة البيانات: PostgreSQL 15 أو أحدث. الجداول والقيود والصلاحيات كلها في `db/migrations/` وتُطبَّق بالترتيب.

### الاختبارات

```bash
npm run typecheck
npx playwright install --with-deps
npm run test:e2e                  # ملفات الاختبار في tests/
```

الاختبارات تعمل افتراضيًا على فرع التجارب المخصّص للاختبار، فلا تلمس بيانات فرع حقيقي.

## البنية

| المسار | المحتوى |
| --- | --- |
| `src/app/[locale]` | الصفحات بالعربية والإنجليزية، RTL و LTR من نفس المكوّنات |
| `src/lib` | منطق البيع والمخزون والتزامن والصلاحيات والتكاملات |
| `db/migrations` | مخطط قاعدة البيانات بالترتيب |
| `scripts` | الترحيل والبيانات الأولية والنسخ الاحتياطي وفحوص الجودة |
| `tests` | اختبارات شاملة على المتصفح |
| `plan/PLAN.md` | خطة المشروع ومراحلها ومعايير القبول |

## المستندات

- `ARCHITECTURE.md` — البنية والقرارات التقنية.
- `DECISIONS.md` — القرارات ولماذا، والقيم الافتراضية المأخوذة من الخطة.
- `SECURITY.md` — نموذج الصلاحيات والتدقيق.
- `TEST-REPORT.md` — ما تم اختباره، وما لم يُختبر بعد.
- `CLOSING.md` — حالة التسليم وما ينتظر بيانات من صاحب الصيدلية.
- `CONTENT_NEEDS.md` — كل نص أو رقم ينتظر مصدره من صاحب الصيدلية.

---

# pharma — pharmacy POS and stock system

Multi-branch pharmacy point of sale and inventory, Arabic-first and right-to-left, priced in Egyptian pounds. It keeps selling with no connection: sales, returns and shift closes are written on the device and synced to the server when the connection returns, with no duplicates and no selling stock that is not there.

**Live:** https://pharma-phi-three.vercel.app

Built with Next.js (App Router), TypeScript, PostgreSQL and Tailwind. Server-side role checks, an audit trail on every mutation, batch and expiry tracking with FEFO dispensing, per-branch prices, 80 mm receipt printing, shift and cash reconciliation, and a queue for e-invoice and pharmaceutical tracking with regulatory and audit exports.

Run it with the steps above; the schema is entirely in `db/migrations/`, so a fresh database is one command away. The plan and its acceptance criteria are in `plan/PLAN.md`.
