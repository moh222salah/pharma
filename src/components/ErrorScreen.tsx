"use client";

import { usePathname } from "next/navigation";

/** One page for "not there" and "something broke", in the language of the address bar. */
export function ErrorScreen({ kind, retry }: { kind: "404" | "500"; retry?: () => void }) {
  const ar = usePathname()?.startsWith("/ar") ?? false;
  const title = kind === "404" ? (ar ? "الصفحة غير موجودة" : "Page not found") : (ar ? "حدث خطأ غير متوقع" : "Something went wrong");
  const hint = kind === "404"
    ? (ar ? "راجع الرابط أو ارجع للرئيسية." : "Check the address, or go back home.")
    : (ar ? "البيع المحفوظ على الجهاز آمن. جرّب مرة أخرى." : "Sales saved on this device are safe. Try again.");
  return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="card card-pad max-w-sm space-y-3">
        <p className="text-4xl font-extrabold text-accent" dir="ltr">{kind}</p>
        <h1 className="h2">{title}</h1>
        <p className="text-sm text-muted">{hint}</p>
        <div className="flex justify-center gap-2">
          {retry ? <button type="button" className="btn-primary min-h-11" onClick={retry}>{ar ? "أعد المحاولة" : "Try again"}</button> : null}
          <a className="btn-ghost inline-flex min-h-11 items-center" href={ar ? "/ar" : "/en"}>{ar ? "الرئيسية" : "Home"}</a>
        </div>
      </div>
    </main>
  );
}
