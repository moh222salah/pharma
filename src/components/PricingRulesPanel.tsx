"use client";
import { useEffect, useState } from "react";
import type { Locale } from "@/lib/types";
type Suggestion={id:string;sku:string;name_ar:string;name_en:string;current_price:string|null;latest_unit_cost:string|null;market_reference_price:string|null;suggested_price:string|null};
export function PricingRulesPanel({locale,branchId}:{locale:Locale;branchId:string}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[mode,setMode]=useState("manual"),[markup,setMarkup]=useState("20"),[step,setStep]=useState("0.50"),[rows,setRows]=useState<Suggestion[]>([]),[message,setMessage]=useState("");
 const ar=locale==="ar";
 async function load(){
  try{
   const [ruleRes,suggestRes]=await Promise.all([fetch("/api/pricing/rules?branch_id="+encodeURIComponent(branchId)),fetch("/api/pricing/suggestions?branch_id="+encodeURIComponent(branchId))]);
   const rule=await ruleRes.json(),data=await suggestRes.json();
   if(rule.rule){setMode(rule.rule.mode||"manual");setMarkup(String(rule.rule.markup_percent??20));setStep(String(rule.rule.rounding_step??0.5));}
   setRows(Array.isArray(data.suggestions)?data.suggestions:[]);
  }catch{setMessage(ar?"تعذر تحميل بيانات التسعير":"Could not load pricing data");}
 }
 useEffect(()=>{if(open)void load();},[open,branchId]);
 async function save(e:React.FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  try{const r=await fetch("/api/pricing/rules",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({branch_id:branchId,mode,markup_percent:Number(markup),rounding_step:Number(step),cap_at_market_reference:false,auto_apply:false})});
   if(!r.ok)throw new Error();await load();setMessage(ar?"تم حفظ قاعدة التسعير. الأسعار المقترحة لا تُطبق تلقائياً.":"Pricing rule saved. Suggestions are not auto-applied.");
  }catch{setMessage(ar?"فشل حفظ قاعدة التسعير":"Could not save pricing rule");}finally{setBusy(false);}
 }
 const money=(v:string|null)=>v?new Intl.NumberFormat(ar?"ar-EG":"en-EG",{style:"currency",currency:"EGP",maximumFractionDigits:2}).format(Number(v)):"—";
 return <section className="mb-3 overflow-hidden rounded-2xl border border-line bg-surface">
  <button type="button" onClick={()=>setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 p-3 text-start">
   <span><strong className="block text-sm">{ar?"محرك التسعير الديناميكي":"Dynamic pricing engine"}</strong><span className="text-xs text-muted">{ar?"اقتراحات حسب تكلفة الاستلام الفعلية وقاعدة الفرع":"Suggestions from real received cost and branch rules"}</span></span>
   <span className="rounded-xl border border-line px-3 py-1 text-xs">{open?(ar?"إخفاء":"Hide"):(ar?"إعدادات التسعير":"Pricing settings")}</span>
  </button>
  {open?<div className="border-t border-line p-3">
   <form onSubmit={save} className="grid gap-2 sm:grid-cols-4">
    <label className="text-xs text-muted">{ar?"نمط التسعير":"Pricing mode"}<select className="input mt-1" value={mode} onChange={e=>setMode(e.target.value)}><option value="manual">{ar?"يدوي":"Manual"}</option><option value="cost_plus">{ar?"التكلفة + هامش":"Cost plus markup"}</option></select></label>
    <label className="text-xs text-muted">{ar?"هامش الربح %":"Markup %"}<input className="input mt-1" type="number" min="0" max="500" step="0.1" value={markup} onChange={e=>setMarkup(e.target.value)} /></label>
    <label className="text-xs text-muted">{ar?"تقريب السعر":"Rounding step"}<select className="input mt-1" value={step} onChange={e=>setStep(e.target.value)}><option value="0.01">0.01</option><option value="0.25">0.25</option><option value="0.50">0.50</option><option value="1">1.00</option><option value="5">5.00</option></select></label>
    <button className="btn-primary self-end" disabled={busy}>{busy?(ar?"جارٍ الحفظ…":"Saving…"):(ar?"حفظ القاعدة":"Save rule")}</button>
   </form>
   <p className="mt-2 text-[11px] text-muted">{ar?"التسعير المقترح يعتمد على آخر تكلفة استلام فعلية. لا يتم تعديل سعر البيع أوتوماتيكياً، وأسعار الأدوية الخاضعة للتسعير الرسمي لها الأولوية.":"Suggestions use the latest actual receipt cost. POS prices are never changed automatically; applicable regulated medicine prices take precedence."}</p>
   <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[540px] text-xs"><thead><tr className="border-b border-line text-start text-muted"><th className="p-2">{ar?"الصنف":"Product"}</th><th className="p-2">{ar?"تكلفة الاستلام":"Latest cost"}</th><th className="p-2">{ar?"السعر الحالي":"Current POS"}</th><th className="p-2">{ar?"السعر المقترح":"Suggested"}</th><th className="p-2">{ar?"مرجع السوق":"Market ref."}</th></tr></thead><tbody>{rows.filter(x=>x.suggested_price).slice(0,30).map(x=><tr key={x.id} className="border-b border-line/60"><td className="p-2">{ar?x.name_ar:x.name_en}</td><td className="p-2">{money(x.latest_unit_cost)}</td><td className="p-2">{money(x.current_price)}</td><td className="p-2 font-semibold">{money(x.suggested_price)}</td><td className="p-2">{money(x.market_reference_price)}</td></tr>)}</tbody></table></div>
   {message?<p role="status" className="mt-2 text-xs text-muted">{message}</p>:null}
  </div>:null}
 </section>;
}
