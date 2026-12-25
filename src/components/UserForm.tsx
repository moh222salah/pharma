"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

export function UserForm({ locale, branches, roles }: { locale: Locale; branches: { id: string; name_ar: string }[]; roles?: { key: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", role: "cashier", branch_id: branches[0]?.id ?? "", password: "" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/users", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, branch_id: form.role === "owner" ? null : form.branch_id }),
      });
      if (res.ok) { setMsg("✓"); setForm({ ...form, name: "", email: "", password: "" }); router.refresh(); }
      else setMsg(t(locale, "error_generic"));
    } finally { setBusy(false); }
  }

  if (!open) return <button className="btn-primary btn-sm" onClick={() => setOpen(true)}>+ {t(locale, "new_user")}</button>;

  return (
    <form onSubmit={submit} className="card card-pad w-full max-w-xl">
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className="label">{t(locale, "name")}</label><input aria-label={t(locale, "name")} className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div><label className="label">{t(locale, "email")}</label><input aria-label={t(locale, "email")} className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} dir="ltr" /></div>
        <div>
          <label className="label">{t(locale, "role")}</label>
          <select aria-label={t(locale, "role")} className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {(roles?.length ? roles : [
              { key: "cashier", name: t(locale, "role_cashier") },
              { key: "manager", name: t(locale, "role_manager") },
              { key: "owner", name: t(locale, "role_owner") },
            ]).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t(locale, "branch")}</label>
          <select aria-label={t(locale, "branch")} className="input" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label">{t(locale, "password")}</label>
          <input aria-label={t(locale, "password")} className="input" type="password" minLength={10} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} dir="ltr" />
          <p className="mt-1 text-[11px] text-muted">10+ characters</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button className="btn-primary" disabled={busy}>{t(locale, "save")}</button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t(locale, "cancel")}</button>
        {msg ? <span className="text-sm text-accent">{msg}</span> : null}
      </div>
    </form>
  );
}
