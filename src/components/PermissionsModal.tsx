"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ACTIONS, SECTIONS, type ActionKey } from "@/lib/permissions";
import { WORK_GROUPS, PENDING_PERMISSIONS } from "@/lib/workgroups";

/** The catalogue as a reader counts it: every permission, built or still being built. */
const CATALOGUE = WORK_GROUPS.reduce((n, g) => n + g.perms.length, 0);
import type { Locale } from "@/lib/types";

export type RoleRow = {
  key: string;
  name_ar: string;
  name_en: string;
  is_system: boolean;
  locked: boolean;
  perms: string[];
};

type Mode = "role-new" | "role-edit" | "user";

/**
 * One dialog for both jobs: a role's permissions, and one person's permissions. The matrix is
 * sections down the side and the actions each section really has across, so no cell is a switch
 * that does nothing.
 */
export function PermissionsModal({
  locale,
  roles,
  all,
  mode,
  role,
  user,
  label,
  variant = "primary",
  mine,
  canDefineRoles = true,
}: {
  locale: Locale;
  roles: RoleRow[];
  all: string[];
  mode: Mode;
  role?: RoleRow;
  user?: { id: string; name: string; email: string; role: string; perms: string[]; overrides: { perm: string; allowed: boolean }[] };
  label: string;
  variant?: "primary" | "ghost";
  /** What the person doing the editing holds himself: a cell outside it is not his to give. */
  mine?: string[];
  canDefineRoles?: boolean;
}) {
  const router = useRouter();
  const ar = locale === "ar";
  const [open, setOpen] = useState(false);
  // The dialog lives on the body, not inside the hero it was opened from: a transformed ancestor
  // would otherwise anchor a fixed backdrop to the band instead of the screen.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);

  const [nameAr, setNameAr] = useState(role?.name_ar ?? "");
  const [nameEn, setNameEn] = useState(role?.name_en ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set(role?.perms ?? []));
  // Two readings of one catalogue: the work a person is trusted with, and the screens it opens.
  const [view, setView] = useState<"work" | "screen">("work");
  const [userRole, setUserRole] = useState(user?.role ?? roles[0]?.key ?? "cashier");
  const [overrides, setOverrides] = useState<Map<string, boolean>>(
    new Map((user?.overrides ?? []).map((o) => [o.perm, o.allowed])),
  );

  const rolePerms = useMemo(() => {
    const r = roles.find((x) => x.key === userRole);
    return new Set(r?.locked ? all : r?.perms ?? []);
  }, [roles, userRole, all]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("input, select, button")?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);

  const locked = mode === "role-edit" && role?.locked;
  // The ceiling, drawn before the click rather than refused after it: a permission the person
  // editing does not hold himself is not his to hand out, so the cell is inert and says why.
  const outside = (perm: string) => (mine ? !mine.includes(perm) : false);
  const ceiling = mine ? all.filter((p) => !mine.includes(p)).length : 0;
  const columns = ACTIONS.filter((a) => SECTIONS.some((s) => s.actions[a.key]));

  function toggle(perm: string) {
    if (locked || PENDING_PERMISSIONS.includes(perm)) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(perm)) next.delete(perm); else next.add(perm);
      return next;
    });
  }

  function toggleRow(sectionId: string, on: boolean) {
    if (locked) return;
    const s = SECTIONS.find((x) => x.id === sectionId);
    if (!s) return;
    setPicked((prev) => {
      const next = new Set(prev);
      for (const p of Object.values(s.actions) as string[]) { if (on) next.add(p); else next.delete(p); }
      return next;
    });
  }

  function toggleColumn(action: ActionKey, on: boolean) {
    if (locked) return;
    setPicked((prev) => {
      const next = new Set(prev);
      for (const s of SECTIONS) {
        const p = s.actions[action];
        if (!p) continue;
        if (on) next.add(p); else next.delete(p);
      }
      return next;
    });
  }

  function cycleOverride(perm: string) {
    setOverrides((prev) => {
      const next = new Map(prev);
      const current = next.get(perm);
      if (current === undefined) next.set(perm, true);
      else if (current === true) next.set(perm, false);
      else next.delete(perm);
      return next;
    });
  }

  const roleOn = (perm: string) => rolePerms.has(perm);
  const effective = (perm: string) => overrides.has(perm) ? overrides.get(perm)! : roleOn(perm);

  async function save() {
    setBusy(true); setMsg(null);
    try {
      const res = mode === "user"
        ? await fetch(`/api/users/${user!.id}/permissions`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: userRole, overrides: [...overrides].map(([perm, allowed]) => ({ perm, allowed })) }),
          })
        : await fetch("/api/roles", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key: mode === "role-edit" ? role?.key : undefined, name_ar: nameAr, name_en: nameEn, perms: [...picked].filter((x) => !PENDING_PERMISSIONS.includes(x)) }),
          });
      if (res.ok) { setOpen(false); router.refresh(); }
      else setMsg(ar ? "تعذّر الحفظ" : "Could not save");
    } finally { setBusy(false); }
  }

  const counts = mode === "user"
    ? all.filter((p) => effective(p)).length
    : picked.size;

  return (
    <>
      <button
        type="button"
        className={variant === "primary" ? "btn-primary btn-sm" : "btn-ghost btn-sm"}
        onClick={() => setOpen(true)}
        data-testid={mode === "user" ? `edit-perms-${user?.id?.slice(0, 8)}` : "new-role"}
      >
        {label}
      </button>

      {open && mounted ? createPortal(
        <div className="perm-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="perm-panel" role="dialog" aria-modal="true" aria-label={label} ref={panel} data-testid="perm-modal">
            <div className="perm-head">
              <div className="min-w-0">
                <h2 className="text-base font-bold">
                  {mode === "user" ? (ar ? "صلاحيات" : "Permissions") + " · " + user?.name : ar ? "دور جديد" : "New role"}
                </h2>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {mode === "user"
                    ? (ar ? `${counts} من ${CATALOGUE} صلاحية في المصفوفة` : `${counts} of ${CATALOGUE} permissions in the catalogue`)
                    : (ar ? `${counts} من ${all.length} صلاحية` : `${counts} of ${all.length} permissions`)}
                </p>
              </div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label={ar ? "إغلاق" : "Close"}>✕</button>
            </div>

            {mode !== "user" ? (
              <div className="perm-names">
                <label className="block">
                  <span className="perm-field-label">{ar ? "الاسم بالعربية" : "Arabic name"}</span>
                  <input className="input" value={nameAr} onChange={(e) => setNameAr(e.target.value)} required aria-label={ar ? "الاسم بالعربية" : "Arabic name"} />
                </label>
                <label className="block">
                  <span className="perm-field-label">{ar ? "الاسم بالإنجليزية" : "English name"}</span>
                  <input className="input" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} required aria-label={ar ? "الاسم بالإنجليزية" : "English name"} />
                </label>
              </div>
            ) : (
              <div className="perm-names">
                <label className="block">
                  <span className="perm-field-label">{ar ? "الدور" : "Role"}</span>
                  <select className="input" value={userRole} onChange={(e) => setUserRole(e.target.value)} aria-label={ar ? "الدور" : "Role"}>
                    {roles.map((r) => (
                      <option key={r.key} value={r.key} disabled={r.locked && !canDefineRoles}>{ar ? r.name_ar : r.name_en}</option>
                    ))}
                  </select>
                </label>
                <p className="self-end text-[11px] text-muted">
                  {ar ? "اضغط الخانة: صلاحية الدور ← منح ← منع" : "Tap a cell: role permission, grant, deny"}
                </p>
              </div>
            )}

            {mode === "user" && ceiling > 0 ? (
              <p className="perm-locked">
                {ar ? `الخانات الباهتة صلاحيات لا تملكها أنت (${ceiling})، فلا يمكنك منحها أو سحبها.`
                    : `Greyed cells are permissions you do not hold (${ceiling}), so you cannot grant or withdraw them.`}
              </p>
            ) : null}
            {locked ? (
              <p className="perm-locked">{ar ? "دور المالك محفوظ: يملك كل الصلاحيات دائماً ولا يمكن سلبها." : "The owner role is locked: it always holds every permission."}</p>
            ) : null}

            {/* The work reading: what this person may do at the counter, grouped the way the job is
                grouped, each permission carrying its own one-line meaning in both languages. */}
            <div className="perm-tabs" role="tablist" aria-label={ar ? "طريقة العرض" : "View"}>
              <button type="button" role="tab" aria-selected={view === "work"} className={`perm-tab ${view === "work" ? "is-on" : ""}`} onClick={() => setView("work")} data-testid="perm-view-work">
                {ar ? "حسب العمل" : "By the work"}
              </button>
              <button type="button" role="tab" aria-selected={view === "screen"} className={`perm-tab ${view === "screen" ? "is-on" : ""}`} onClick={() => setView("screen")} data-testid="perm-view-screen">
                {ar ? "حسب الشاشة" : "By the screen"}
              </button>
            </div>

            <div className={`perm-scroll ${view === "work" ? "" : "hidden"}`} data-testid="perm-work">
              {WORK_GROUPS.map((g) => {
                const built = g.perms.filter((x) => !x.pending).length;
                const held = g.perms.filter((x) => !x.pending && (mode === "user" ? effective(x.key) : picked.has(x.key))).length;
                const toBuild = g.perms.length - built;
                return (
                  <section key={g.id} className="perm-group">
                    <header className="perm-group-head">
                      <h3 className="perm-group-title">{ar ? g.ar : g.en}</h3>
                      {/* Two statements, not one sentence with a separator in it: the count of what
                          the role holds, and the count of what is still being built. A middle dot
                          between two numbers in an Arabic line reads as one number. */}
                      <span className="perm-group-count" data-testid={`perm-count-${g.id}`}>
                        {toBuild ? (
                          <span className="perm-count-pending" data-testid={`perm-pending-${g.id}`}>
                            {ar ? `${toBuild} قيد البناء` : `${toBuild} to build`}
                          </span>
                        ) : null}
                        <span>{ar ? `${held} من ${built}` : `${held} of ${built}`}</span>
                      </span>
                    </header>
                    <ul className="perm-work-list">
                      {g.perms.map((x) => {
                        const on = mode === "user" ? effective(x.key) : picked.has(x.key);
                        const blocked = Boolean(x.pending) || (mode === "user" && outside(x.key));
                        return (
                          <li key={x.key}>
                            <button
                              type="button"
                              disabled={blocked}
                              aria-pressed={on}
                              data-testid={`perm-work-item-${x.key}`}
                              className={`perm-work-item ${on ? "is-on" : ""} ${x.pending ? "is-pending" : ""}`}
                              onClick={() => (mode === "user" ? cycleOverride(x.key) : toggle(x.key))}
                              title={x.pending ? (ar ? "الصلاحية متاحة في المصفوفة، والوظيفة التي تحكمها قيد البناء" : "The permission is in the catalogue; the behaviour it governs is being built") : undefined}
                            >
                              <span className="perm-work-mark" aria-hidden>{on ? "✓" : ""}</span>
                              <span className="min-w-0 flex-1">
                                <span className="perm-work-ar">{ar ? x.ar : x.en}</span>
                                <span className="perm-work-en">{ar ? x.en : x.ar}</span>
                              </span>
                              {x.pending ? <span className="perm-pending">{ar ? "قيد البناء" : "To build"}</span> : null}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>

            <div className={`perm-scroll ${view === "screen" ? "" : "hidden"}`}>
            {/* Desktop: the matrix. Phone: one card per section, because a six-column table at 390 is a scroll. */}
            <div className="perm-table-wrap hidden md:block">
              <table className="perm-table">
                <thead>
                  <tr>
                    <th className="perm-sec">{ar ? "القسم" : "Section"}</th>
                    {columns.map((a) => {
                      const allOn = SECTIONS.every((s) => !s.actions[a.key] || (mode === "user" ? effective(s.actions[a.key]!) : picked.has(s.actions[a.key]!)));
                      return (
                        <th key={a.key}>
                          <button type="button" className="perm-col" onClick={() => toggleColumn(a.key, !allOn)} title={ar ? "تحديد الكل" : "Select all"}>
                            {ar ? a.ar : a.en}
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {SECTIONS.map((s) => {
                    const perms = Object.values(s.actions) as string[];
                    const rowOn = perms.every((p) => (mode === "user" ? effective(p) : picked.has(p)));
                    return (
                      <tr key={s.id}>
                        <th scope="row" className="perm-sec">
                          <button type="button" className="perm-row" onClick={() => toggleRow(s.id, !rowOn)}>{ar ? s.ar : s.en}</button>
                        </th>
                        {columns.map((a) => {
                          const perm = s.actions[a.key];
                          if (!perm) return <td key={a.key} className="perm-none">·</td>;
                          if (mode === "user") {
                            const state = overrides.has(perm) ? (overrides.get(perm) ? "grant" : "deny") : "inherit";
                            if (outside(perm)) {
                              return (
                                <td key={a.key}>
                                  <span className="perm-cell perm-ceiling" role="img"
                                        title={ar ? "لا تملك هذه الصلاحية، فلا تستطيع منحها" : "You do not hold this permission, so you cannot grant it"}
                                        aria-label={`${ar ? s.ar : s.en} ${ar ? a.ar : a.en} — ${ar ? "خارج صلاحياتك" : "outside your own permissions"}`}>
                                    {state === "inherit" ? (roleOn(perm) ? "✓" : "") : state === "grant" ? "+" : "✕"}
                                  </span>
                                </td>
                              );
                            }
                            return (
                              <td key={a.key}>
                                <button type="button" className={`perm-cell perm-${state}`} onClick={() => cycleOverride(perm)} aria-label={`${ar ? s.ar : s.en} ${ar ? a.ar : a.en}`}>
                                  {state === "inherit" ? (roleOn(perm) ? "✓" : "") : state === "grant" ? "+" : "✕"}
                                </button>
                              </td>
                            );
                          }
                          return (
                            <td key={a.key}>
                              <button type="button" className={`perm-cell ${picked.has(perm) ? "perm-on" : ""}`} onClick={() => toggle(perm)} aria-pressed={picked.has(perm)} aria-label={`${ar ? s.ar : s.en} ${ar ? a.ar : a.en}`}>
                                {picked.has(perm) ? "✓" : ""}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-2 md:hidden">
              {SECTIONS.map((s) => {
                const perms = Object.entries(s.actions) as [ActionKey, string][];
                const rowOn = perms.every(([, p]) => (mode === "user" ? effective(p) : picked.has(p)));
                return (
                  <div key={s.id} className="perm-card">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold">{ar ? s.ar : s.en}</span>
                      <button type="button" className="perm-mini" onClick={() => toggleRow(s.id, !rowOn)}>
                        {rowOn ? (ar ? "إلغاء الكل" : "Clear") : (ar ? "تحديد الكل" : "Select all")}
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {perms.map(([action, perm]) => {
                        const on = mode === "user" ? effective(perm) : picked.has(perm);
                        const state = mode === "user" ? (overrides.has(perm) ? (overrides.get(perm) ? "grant" : "deny") : "inherit") : "role";
                        if (mode === "user" && outside(perm)) {
                          return (
                            <span key={perm} className={`perm-chip perm-ceiling ${on ? "perm-chip-on" : ""}`}
                                  title={ar ? "لا تملك هذه الصلاحية، فلا تستطيع منحها" : "You do not hold this permission, so you cannot grant it"}>
                              {ACTIONS.find((x) => x.key === action)?.[ar ? "ar" : "en"]}
                            </span>
                          );
                        }
                        return (
                          <button
                            key={perm}
                            type="button"
                            onClick={() => (mode === "user" ? cycleOverride(perm) : toggle(perm))}
                            className={`perm-chip ${on ? "perm-chip-on" : ""} ${state === "grant" ? "perm-chip-grant" : ""} ${state === "deny" ? "perm-chip-deny" : ""}`}
                            aria-pressed={on}
                          >
                            {ACTIONS.find((x) => x.key === action)?.[ar ? "ar" : "en"]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            </div>

            <div className="perm-foot">
              <button type="button" className="btn-primary" disabled={busy || (mode !== "user" && (!nameAr || !nameEn))} onClick={save}>
                {ar ? "حفظ" : "Save"}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{ar ? "إلغاء" : "Cancel"}</button>
              {msg ? <span className="text-sm text-bad">{msg}</span> : null}
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
