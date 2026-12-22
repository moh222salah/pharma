"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t, type Dict, type Locale } from "@/lib/i18n";

export function CustomerPanel({
  locale, customer,
}: {
  locale: Locale;
  customer?: { id: string; name: string; balance: number };
}) {
  const key = (k: keyof Dict) => t(locale, k);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function send(body: any) {
    setBusy(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      setMsg(res.ok ? (body.action === "payment" ? key("payment_saved") : key("customer_saved")) : (data.error ?? key("error_generic")));
      if (res.ok) { setName(""); setPhone(""); setAmount(""); router.refresh(); }
    } finally { setBusy(false); }
  }

  if (!customer) {
    return (
      <div className="flex flex-wrap items-end gap-2">
        {open ? (
          <>
            <input className="input w-40" value={name} onChange={(e) => setName(e.target.value)}
                   placeholder={key("name")} aria-label={key("name")} data-testid="customer-name" />
            <input className="input w-40" value={phone} onChange={(e) => setPhone(e.target.value)}
                   placeholder={key("customer_phone")} aria-label={key("customer_phone")} data-testid="customer-phone" inputMode="tel" />
            <button className="btn-primary" disabled={busy || !name} data-testid="customer-save"
                    onClick={() => send({ name, phone })}>{key("save")}</button>
            <button className="btn-ghost" onClick={() => setOpen(false)}>{key("cancel")}</button>
          </>
        ) : (
          <button className="btn-primary" onClick={() => setOpen(true)} data-testid="customer-new">{key("add_customer")}</button>
        )}
        {msg ? <span className="text-xs text-ink/60">{msg}</span> : null}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-1">
      {open ? (
        <>
          <input className="input w-24 py-1 text-end" inputMode="decimal" value={amount}
                 onChange={(e) => setAmount(e.target.value)} placeholder={key("amount")}
                 aria-label={key("amount")} data-testid={`pay-amount-${customer.id}`} />
          <button className="btn-primary btn-sm" disabled={busy || !(Number(amount) > 0)}
                  data-testid={`pay-save-${customer.id}`}
                  onClick={() => send({ action: "payment", customer_id: customer.id, amount: Number(amount) })}>
            {key("save")}
          </button>
          <button className="btn-ghost btn-sm" onClick={() => setOpen(false)}>{key("cancel")}</button>
        </>
      ) : (
        <button className="btn-ghost btn-sm" onClick={() => setOpen(true)} data-testid={`pay-open-${customer.id}`}>
          {key("record_payment")}
        </button>
      )}
      {msg ? <span className="text-xs text-ink/60">{msg}</span> : null}
    </div>
  );
}
