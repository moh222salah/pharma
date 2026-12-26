"use client";

import { useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";

type RowError = { sheet: string; row: number; column: string; message: string };
type Counts = { branches: number; products: number; prices: number; batches: number };
type Result = { mode: string; ok: boolean; counts: Counts; errors: RowError[]; after?: Record<string, number> };

/* The server answers with a code, not a sentence: the same check has to read the same way in
   both languages, and the code is what a support call can quote. */
const MESSAGES: Record<string, { ar: string; en: string }> = {
  required: { ar: "مطلوب ولا يجوز تركه فارغاً", en: "required, cannot be empty" },
  sku_exists: { ar: "هذا الكود موجود بالفعل في النظام", en: "this sku already exists" },
  duplicate_in_file: { ar: "الكود مكرر داخل الملف", en: "duplicate sku in the file" },
  unknown_sku: { ar: "الكود غير موجود في ورقة الأصناف", en: "sku is not in the products sheet" },
  unknown_branch: { ar: "كود الفرع غير موجود في ورقة الفروع", en: "branch code is not in the branches sheet" },
  branch_exists: { ar: "هذا الفرع موجود بالفعل", en: "this branch already exists" },
  batch_exists: { ar: "هذه التشغيلة موجودة بالفعل لنفس الصنف والفرع", en: "this batch already exists for that item and branch" },
  unparseable_date: { ar: "التاريخ غير مقروء، اكتبه سنة-شهر-يوم", en: "date is unreadable, write it year-month-day" },
  not_a_price: { ar: "السعر يجب أن يكون رقماً أكبر من صفر", en: "price must be a number above zero" },
  not_a_percentage: { ar: "النسبة يجب أن تكون بين 0 و 100", en: "rate must be between 0 and 100" },
  not_a_whole_number: { ar: "يجب أن يكون عدداً صحيحاً", en: "must be a whole number" },
  negative: { ar: "لا يجوز أن يكون سالباً", en: "cannot be negative" },
  sheet_missing: { ar: "الورقة غير موجودة في الملف", en: "sheet is missing from the workbook" },
  missing_file: { ar: "لم يتم اختيار ملف", en: "no file chosen" },
  unreadable_workbook: { ar: "الملف غير مقروء كملف إكسل", en: "the file is not a readable workbook" },
  file_too_large: { ar: "الملف أكبر من 4 ميجابايت", en: "the file is larger than 4 MB" },
};

/* The server answers a row problem with a code; the shop reads a sentence. */
const SUPPLIER_MESSAGES: Record<string, { ar: string; en: string }> = {
  missing_barcode: { ar: "بلا باركود، لم يُستورد", en: "no barcode, not imported" },
  duplicate_in_file: { ar: "كود مكرر داخل الملف", en: "duplicate code in the file" },
  missing_name: { ar: "بلا اسم، لم يُستورد", en: "no name, not imported" },
  no_barcode_column: { ar: "لا يوجد عمود باركود في الملف", en: "the file has no barcode column" },
  empty_sheet: { ar: "الملف فارغ", en: "the sheet is empty" },
  unreadable_workbook: { ar: "الملف غير مقروء", en: "the file cannot be read" },
  file_too_large: { ar: "الملف أكبر من 4 ميجابايت", en: "the file is larger than 4 MB" },
  missing_file: { ar: "لم يتم اختيار ملف", en: "no file chosen" },
};

export function ImportCatalogue({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [done, setDone] = useState<Record<string, number> | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function send(mode: "dry" | "commit") {
    if (!file) return;
    setBusy(true); setFailure(null); setDone(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("mode", mode);
      const res = await fetch("/api/import/catalogue", { method: "POST", body });
      const json = await res.json();
      if (!res.ok) { setFailure(json?.error ?? `HTTP ${res.status}`); setResult(null); return; }
      setResult(json);
      if (mode === "commit" && json.ok) setDone(json.after ?? null);
    } catch (e) {
      setFailure(String(e).slice(0, 120));
    } finally {
      setBusy(false);
    }
  }

  const msg = (code: string) => (MESSAGES[code] ? MESSAGES[code][ar ? "ar" : "en"] : code);
  const counts = result?.counts;

  return (
    <div className="space-y-4">
      <section className="card card-pad">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="text-sm font-semibold">{t(locale, "import_pick")}</div>
            <div className="text-xs text-muted">{t(locale, "import_sub")}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={input}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); setDone(null); }}
              data-import-file
            />
            <button type="button" className="btn-ghost" onClick={() => input.current?.click()}>
              {file ? file.name : t(locale, "import_choose")}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={!file || busy}
              onClick={() => send("dry")}
              data-import-dry
            >
              {busy && !result ? t(locale, "loading") : t(locale, "import_dry")}
            </button>
          </div>
        </div>
        {failure ? <p className="mt-3 text-sm text-danger">{failure}</p> : null}
      </section>

      {counts ? (
        <section className="card card-pad" data-import-result={result?.ok ? "clean" : "errors"}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="h2">{t(locale, "import_counts")}</h2>
            <span className={`text-xs font-semibold ${result?.ok ? "text-accent" : "text-danger"}`}>
              {result?.ok ? t(locale, "import_ready") : `${result?.errors.length} ${t(locale, "import_errors")}`}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([["branches", "nav_branches"], ["products", "nav_products"], ["prices", "import_prices"], ["batches", "import_batches"]] as const).map(([k, label]) => (
              <div key={k} className="rounded-xl border border-line bg-surface px-3 py-2">
                <dt className="text-[11px] text-muted">{t(locale, label as any)}</dt>
                <dd className="text-xl font-bold tabular-nums" dir="ltr">{counts[k as keyof Counts]}</dd>
              </div>
            ))}
          </dl>

          {result?.errors.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="table min-w-[560px]" data-import-errors>
                <thead>
                  <tr>
                    <th>{t(locale, "import_sheet")}</th>
                    <th>{t(locale, "import_row")}</th>
                    <th>{t(locale, "import_column")}</th>
                    <th>{t(locale, "import_problem")}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.errors.map((e, i) => (
                    <tr key={i}>
                      <td className="whitespace-nowrap">{e.sheet}</td>
                      <td className="tabular-nums" dir="ltr">{e.row || "—"}</td>
                      <td className="font-mono text-xs" dir="ltr">{e.column || "—"}</td>
                      <td className="text-danger">{msg(e.message)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {result?.ok && !done ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" className="btn-primary" disabled={busy} onClick={() => send("commit")} data-import-commit>
                {busy ? t(locale, "loading") : t(locale, "import_confirm")}
              </button>
              <span className="text-xs text-muted">{t(locale, "import_confirm_hint")}</span>
            </div>
          ) : null}

          {done ? (
            <div className="mt-4 rounded-xl border border-accent/40 bg-accent/5 p-3" data-import-done>
              <div className="text-sm font-semibold">{t(locale, "import_done")}</div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted tabular-nums" dir="ltr">
                <span>products {done.products}</span>
                <span>prices {done.prices}</span>
                <span>batches {done.batches}</span>
                <span>branches {done.branches}</span>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
      <SupplierFile locale={locale} />
    </div>
  );
}

/* The distributor's own file. It is not the template: any single sheet, Arabic or English headers,
   columns in any order. The report is plain words - how many rows will bind, how many carry no
   barcode, how many repeat a code, how many are already in the shop - and the commit writes in one
   transaction. A blank cell stays blank. */
function SupplierFile({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  async function send(mode: "dry" | "commit") {
    if (!file) return;
    setBusy(true); setErr(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("mode", mode);
      const r = await fetch("/api/import/supplier", { method: "POST", body });
      const j = await r.json();
      if (!r.ok) { setErr(j?.error ?? `HTTP ${r.status}`); return; }
      setRes(j);
    } catch (e) {
      setErr(String(e).slice(0, 120));
    } finally { setBusy(false); }
  }

  const c = res?.counts;
  return (
    <section className="card card-pad" data-supplier-import>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="text-sm font-semibold">{ar ? "ملف الموزّع" : "The distributor's file"}</div>
          <div className="text-xs text-muted">
            {ar ? "أي ملف إكسل أو CSV، عناوين عربية أو إنجليزية، بأي ترتيب. يُقرأ بالعنوان لا بالعمود."
                : "Any xlsx or csv, Arabic or English headers, any column order. Read by header, never by position."}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden"
                 onChange={(e) => { setFile(e.target.files?.[0] ?? null); setRes(null); setErr(null); }} data-supplier-file />
          <button type="button" className="btn-ghost btn-sm" onClick={() => input.current?.click()}>
            {file ? file.name : ar ? "اختر الملف" : "Choose file"}
          </button>
          <button type="button" className="btn-ghost btn-sm" disabled={!file || busy} onClick={() => send("dry")} data-supplier-dry>
            {ar ? "مراجعة أولاً" : "Dry run"}
          </button>
          <button type="button" className="btn-primary btn-sm" disabled={!file || busy || !res?.ok} onClick={() => send("commit")} data-supplier-commit>
            {busy ? t(locale, "loading") : ar ? "استيراد" : "Import"}
          </button>
        </div>
      </div>
      {err ? <p className="mt-3 text-sm text-danger" role="status">{err}</p> : null}
      {c ? (
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4" data-supplier-report>
          {[
            [ar ? "سجلات في الملف" : "rows in file", c.rows],
            [ar ? "ستُربط بالباركود" : "will bind", c.bind],
            [ar ? "بلا باركود" : "no barcode", c.missingBarcode],
            [ar ? "كود مكرر" : "duplicate code", c.duplicates],
            [ar ? "موجود بالفعل" : "already in the shop", c.existing],
            [ar ? "بلا اسم" : "no name", c.missingName],
            [ar ? "أسعار ستُكتب" : "prices written", c.prices],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-lg border border-line px-2 py-1.5">
              <div className="text-muted">{label}</div>
              <div className="font-bold tabular-nums" dir="ltr">{String(value)}</div>
            </div>
          ))}
        </div>
      ) : null}
      {res?.errors?.length ? (
        <ul className="mt-3 space-y-1 text-xs text-danger" dir="auto" data-supplier-refused>
          {res.errors.slice(0, 8).map((e: any, i: number) => (
            <li key={i}>{ar ? `السطر ${e.row}: ${SUPPLIER_MESSAGES[e.message]?.ar ?? e.message}` : `row ${e.row}: ${SUPPLIER_MESSAGES[e.message]?.en ?? e.message}`}</li>
          ))}
        </ul>
      ) : null}
      {c ? (
        <p className="mt-2 text-[11px] text-muted" dir="auto" data-supplier-sum>
          {ar
            ? `${c.rows} سطر = ${c.bind} سيُربط + ${c.missingBarcode} بلا باركود + ${c.duplicates} كود مكرر + ${c.existing} موجود بالفعل + ${c.missingName} بلا اسم`
            : `${c.rows} rows = ${c.bind} will bind + ${c.missingBarcode} no barcode + ${c.duplicates} duplicate code + ${c.existing} already in the shop + ${c.missingName} no name`}
        </p>
      ) : null}
      {res?.ok && res?.mode === "commit" ? (
        <p className="mt-3 text-sm font-semibold text-success" role="status" data-supplier-done>
          {ar ? "تم الاستيراد وحُفظ الباركود لكل صنف." : "Imported; every barcode is bound."}
        </p>
      ) : null}
    </section>
  );
}
