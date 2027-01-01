"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/types";

type Values = { pharmacy_name_ar:string; pharmacy_name_en:string; branch_name_ar:string; branch_name_en:string; address:string; phone:string; whatsapp:string; owner_name:string; email:string; password:string; confirm:string };
const initial: Values = { pharmacy_name_ar:"", pharmacy_name_en:"", branch_name_ar:"", branch_name_en:"", address:"", phone:"", whatsapp:"", owner_name:"", email:"", password:"", confirm:"" };

export function PharmacySetupWizard({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  const router = useRouter();
  const [step,setStep] = useState(0);
  const [v,setV] = useState(initial);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [showPassword,setShowPassword] = useState(false);
  const labels = ar ? ["بيانات الصيدلية","الفرع الأول","حساب المالك"] : ["Pharmacy profile","First branch","Owner account"];
  const set = (key:keyof Values,value:string) => setV(old=>({...old,[key]:value}));
  const field = (key:keyof Values,label:string,opts:{type?:string;dir?:string;required?:boolean;hint?:string}={}) => (
    <label className="block min-w-0">
      <span className="label">{label}</span>
      <input className="input" dir={opts.dir ?? "auto"} type={opts.type ?? "text"} required={opts.required}
        autoComplete={key==="email"?"email":key==="password"?"new-password":"off"}
        value={v[key]} onChange={e=>set(key,e.target.value)} />
      {opts.hint ? <span className="mt-1 block text-xs text-muted">{opts.hint}</span> : null}
    </label>
  );
  async function submit() {
    if (v.password.length < 12) { setError(ar?"كلمة المرور يجب ألا تقل عن 12 حرفًا.":"Password must be at least 12 characters."); return; }
    if (v.password !== v.confirm) { setError(ar?"كلمتا المرور غير متطابقتين.":"Passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/setup",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(v)});
      const data = await res.json();
      if (!res.ok) {
        const messages:Record<string,string> = ar
          ? {setup_unavailable:"هذا النظام يحتوي بالفعل على بيانات صيدلية. لا يمكن إنشاء صيدلية ثانية قبل تفعيل عزل المؤسسات.",email_exists:"البريد الإلكتروني مستخدم بالفعل.",invalid_fields:"راجع البيانات المطلوبة وكلمة المرور.",invalid_phone:"راجع رقم الهاتف.",setup_failed:"تعذر إكمال التأسيس. لم يتم اعتماد العملية."}
          : {setup_unavailable:"This installation already contains pharmacy data. A second pharmacy requires tenant isolation.",email_exists:"This email is already in use.",invalid_fields:"Check required fields and password.",invalid_phone:"Check the phone number.",setup_failed:"Setup failed. The transaction was not completed."};
        setError(messages[data.error] ?? messages.setup_failed);
        return;
      }
      router.replace(`/${locale}/pos`);
      router.refresh();
    } catch { setError(ar?"تعذر الاتصال بالخادم. حاول مرة أخرى.":"Could not reach the server. Please retry."); }
    finally { setBusy(false); }
  }
  return (
    <div className="w-full max-w-2xl">
      <div className="mb-7 flex items-center justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">PHARMA · FIRST RUN</p><h1 className="h1 mt-1">{ar?"تأسيس صيدليتك":"Set up your pharmacy"}</h1><p className="muted mt-1">{ar?"ثلاث خطوات لتجهيز بيئة التشغيل والفرع الأول.":"Three steps to configure your workspace and first branch."}</p></div>
        <a className="btn-ghost btn-sm" href={`/${locale}/login`}>{ar?"لدي حساب":"I have an account"}</a>
      </div>
      <div className="mb-6 grid grid-cols-3 gap-2" aria-label={ar?"مراحل التأسيس":"Setup steps"}>
        {labels.map((label,i)=><div key={label} className={`rounded-xl border p-3 ${step===i?"border-accent bg-accent-soft":"border-line/70"}`}><div className="text-xs text-muted">{ar?`الخطوة ${i+1}`:`STEP ${i+1}`}</div><div className="mt-1 text-sm font-semibold">{label}</div><div className="mt-2 h-1 rounded-full bg-ink/10"><div className={`h-1 rounded-full bg-accent transition-all ${step>i?"w-full":step===i?"w-1/2":"w-0"}`}/></div></div>)}
      </div>
      <section className="card card-pad space-y-4">
        {step===0 ? <><div><h2 className="h2">{ar?"هوية الصيدلية":"Pharmacy identity"}</h2><p className="text-xs text-muted">{ar?"ستظهر هذه البيانات في واجهة النظام والفواتير.":"These details appear across the app and on receipts."}</p></div><div className="grid gap-3 sm:grid-cols-2">{field("pharmacy_name_ar",ar?"اسم الصيدلية بالعربية":"Pharmacy name (Arabic)",{required:true,dir:"rtl"})}{field("pharmacy_name_en",ar?"اسم الصيدلية بالإنجليزية":"Pharmacy name (English)",{dir:"ltr"})}{field("whatsapp",ar?"واتساب الصيدلية":"Pharmacy WhatsApp",{dir:"ltr",type:"tel"})}</div><div className="rounded-xl bg-surface-2 p-3 text-xs text-muted">{ar?"العملة الحالية: الجنيه المصري (EGP). يمكن إضافة تعدد العملات لاحقًا بعد دعمها محاسبيًا بالكامل.":"Default currency: Egyptian Pound (EGP). Multi-currency can be enabled after full accounting support."}</div></> : null}
        {step===1 ? <><div><h2 className="h2">{ar?"بيانات الفرع الرئيسي":"Main branch details"}</h2><p className="text-xs text-muted">{ar?"سيُنشأ الفرع الأول تلقائيًا بالرمز B1 ويُحدد كفرع رئيسي.":"The first branch is created as B1 and marked as the main branch."}</p></div><div className="grid gap-3 sm:grid-cols-2">{field("branch_name_ar",ar?"اسم الفرع بالعربية":"Branch name (Arabic)",{required:true,dir:"rtl",hint:ar?"يمكنك تركه فارغًا لاستخدام اسم الصيدلية.":"Leave blank to use the pharmacy name."})}{field("branch_name_en",ar?"اسم الفرع بالإنجليزية":"Branch name (English)",{dir:"ltr"})}{field("address",ar?"العنوان":"Address")}{field("phone",ar?"رقم هاتف الفرع":"Branch phone",{dir:"ltr",type:"tel"})}</div></> : null}
        {step===2 ? <><div><h2 className="h2">{ar?"حساب مالك الصيدلية":"Pharmacy owner account"}</h2><p className="text-xs text-muted">{ar?"سيحصل هذا الحساب على صلاحيات المالك الكاملة.":"This account receives the owner role and full administrative permissions."}</p></div><div className="grid gap-3 sm:grid-cols-2">{field("owner_name",ar?"اسم المالك":"Owner name",{required:true})}{field("email",ar?"البريد الإلكتروني":"Email",{required:true,type:"email",dir:"ltr"})}{field("password",ar?"كلمة المرور":"Password",{required:true,type:showPassword?"text":"password",dir:"ltr",hint:ar?"12 حرفًا على الأقل.":"At least 12 characters."})}{field("confirm",ar?"تأكيد كلمة المرور":"Confirm password",{required:true,type:"password",dir:"ltr"})}</div><button type="button" className="btn-ghost btn-sm" onClick={()=>setShowPassword(x=>!x)}>{showPassword?(ar?"إخفاء كلمة المرور":"Hide password"):(ar?"إظهار كلمة المرور":"Show password")}</button></> : null}
        {error ? <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger" role="alert">{error}</p> : null}
        <div className="flex items-center justify-between gap-3 border-t border-line/70 pt-4">
          <button type="button" className="btn-ghost" disabled={step===0||busy} onClick={()=>{setError("");setStep(s=>s-1)}}>{ar?"السابق":"Back"}</button>
          {step<2 ? <button type="button" className="btn-primary" onClick={()=>{setError("");setStep(s=>s+1)}}>{ar?"متابعة":"Continue"}</button> : <button type="button" className="btn-primary min-w-40" disabled={busy} onClick={submit}>{busy?(ar?"جارٍ تأسيس الصيدلية…":"Setting up…"):(ar?"إنشاء الصيدلية والدخول":"Create pharmacy & sign in")}</button>}
        </div>
      </section>
      <p className="mt-4 text-center text-xs text-muted">{ar?"بياناتك تُحفظ في قاعدة النظام. لن يتم إنشاء الحساب إلا بعد نجاح العملية كاملة.":"Your data is stored in the app database. The account is created only if the full transaction succeeds."}</p>
    </div>
  );
}
