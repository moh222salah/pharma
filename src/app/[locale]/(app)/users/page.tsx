import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat } from "@/components/ui";
import { UserForm } from "@/components/UserForm";
import { num } from "@/lib/money";
import { ALL_PERMISSIONS, SECTIONS, ACTIONS, type ActionKey } from "@/lib/permissions";
import { PermissionsModal, type RoleRow } from "@/components/PermissionsModal";
import { ImpersonateButton } from "@/components/ImpersonateButton";

export const dynamic = "force-dynamic";

function PermissionList({ perms, locale }: { perms: string[]; locale: Locale }) {
  const held = new Set(perms);
  return (
    <ul className="perm-list" data-perm-count={`${perms.length}/${ALL_PERMISSIONS.length}`}>
      {SECTIONS.flatMap((s) =>
        (Object.entries(s.actions) as [ActionKey, string][]).map(([action, perm]) => {
          const on = held.has(perm);
          const actionLabel = ACTIONS.find((a) => a.key === action);
          return (
            <li key={perm} className={on ? "perm-on" : "perm-off"}>
              <span className="perm-mark" aria-hidden>{on ? "✓" : "—"}</span>
              <span>{s[locale]} · {actionLabel ? actionLabel[locale] : action}</span>
            </li>
          );
        }),
      )}
    </ul>
  );
}

export default async function UsersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "users.view");
  // A branch manager sees his own branch's staff and only his branch; the list is filtered here
  // and refused on the server, so the screen and the rule can never disagree.
  const seesEveryBranch = user.role === "owner" || user.role === "admin";
  const ownBranch = seesEveryBranch ? null : user.branch_id;

  const users = await q<any>(
    `select u.id, u.email, u.name, u.job_title_ar, u.job_title_en, u.role, u.active, u.demo, b.name_ar as branch_ar,
            r.name_ar as role_ar, r.name_en as role_en, coalesce(r.locked, false) as role_locked
       from users u
       left join branches b on b.id = u.branch_id
       left join roles r on r.key = u.role
      where u.voided_at is null and ($1::uuid is null or u.branch_id = $1::uuid)
      order by u.created_at`,
    [ownBranch],
  );
  const branches = await q<{ id: string; name_ar: string }>(
    `select id, name_ar from branches where active and not is_test and ($1::uuid is null or id = $1::uuid) order by sort_index, code`,
    [ownBranch],
  );

  const roleRows = await q<RoleRow>(
    `select key, name_ar, name_en, is_system, locked from roles where voided_at is null order by locked desc, is_system desc, name_ar`,
  );
  const rolePerms = await q<{ role_key: string; perm: string }>(`select role_key, perm from role_permissions`);
  const overrides = await q<{ user_id: string; perm: string; allowed: boolean }>(`select user_id, perm, allowed from user_permissions`);

  const roles: RoleRow[] = roleRows.map((r) => ({
    ...r,
    perms: r.locked ? ALL_PERMISSIONS : rolePerms.filter((p) => p.role_key === r.key).map((p) => p.perm),
  }));

  // Who may be entered as: the owner and the system admin, never themselves, never a disabled
  // account, and never the owner as far as an admin is concerned. The server refuses each of these
  // on its own; the button simply is not drawn where it would be refused.
  const canEnterAs = (u: any) =>
    (user.role === "owner" || user.role === "admin") &&
    u.id !== user.id &&
    Boolean(u.active) &&
    !(u.role === "owner" && user.role !== "owner");

  // A manager hands out roles that do not outrank his own; the owner hands out every role.
  const assignableRoles = seesEveryBranch ? roles : roles.filter((r) => !r.locked && r.key !== "admin");

  // What each person actually holds: their role's set, plus their own grants, minus their own denials.
  const heldBy = (u: any) => {
    const base = new Set(u.role_locked ? ALL_PERMISSIONS : roles.find((r) => r.key === u.role)?.perms ?? []);
    for (const o of overrides.filter((x) => x.user_id === u.id)) {
      if (o.allowed) base.add(o.perm); else base.delete(o.perm);
    }
    return [...base];
  };

  // What the person doing the editing holds himself. The editor draws that ceiling before the
  // click: a permission he does not have is not a switch he can flip and be refused on.
  const mine = ALL_PERMISSIONS.filter((p) => can(user, p));
  const canDefineRoles = user.role === "owner" || user.role === "admin";

  const live = users.filter((u) => u.active);
  const roleCount = new Set(users.map((u) => u.role)).size;

  return (
    <>
      <PageHeader
        title={t(safe, "users_title")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* A role is a shop-wide definition: the button that creates one is drawn for the two
                roles that may define it, and the server refuses it for anyone else. */}
            {seesEveryBranch && <PermissionsModal locale={safe} roles={roles} all={ALL_PERMISSIONS} mode="role-new" mine={mine} canDefineRoles={canDefineRoles} label={t(safe, "new_role")} variant="ghost" />}
            <UserForm locale={safe} branches={branches} roles={assignableRoles.map((r) => ({ key: r.key, name: safe === "ar" ? r.name_ar : r.name_en }))} />
          </div>
        }
      />
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "users_title")} value={num(users.length, safe)} icon="sales" index={0} />
        <Stat label={t(safe, "active")} value={num(live.length, safe)} tone="ok" index={1} />
        <Stat label={t(safe, "inactive")} value={num(users.length - live.length, safe)} tone={users.length - live.length ? "warn" : "ok"} index={2} />
        <Stat label={t(safe, "role")} value={num(roleCount, safe)} index={3} />
      </div>
      <ListTools target="users" placeholder={t(safe, "search_placeholder")} locale={safe} />

      <div className="card hidden overflow-x-auto md:block">
        <table data-table="users" className="table min-w-[720px]">
          <thead><tr><th>{t(safe, "name")}</th><th>{t(safe, "email")}</th><th>{t(safe, "role")}</th><th>{t(safe, "branch")}</th><th>{t(safe, "status")}</th><th /></tr></thead>
          <tbody>
            {users.map((u) => {
              const perms = heldBy(u);
              return (
                <tr key={u.id} data-row>
                  <td>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      {u.name}
                      {u.demo ? <span className="badge-muted">{t(safe, "demo_data")}</span> : null}
                    </span>
                  </td>
                  <td>
                    <div className="font-mono text-xs" dir="ltr">{u.email}</div>
                    {(() => { const title = safe === "ar" ? u.job_title_ar : u.job_title_en; return title ? <div className="mt-0.5 text-[11px] font-medium text-ink">{title}</div> : null; })()}
                  </td>
                  <td>
                    <details className="perm" data-testid={`perms-${u.role}`}>
                      <summary>
                        <span className="badge-muted">{safe === "ar" ? u.role_ar ?? u.role : u.role_en ?? u.role}</span>
                        <span className="perm-count" dir="ltr">{perms.length}/{ALL_PERMISSIONS.length}</span>
                      </summary>
                      <PermissionList perms={perms} locale={safe} />
                    </details>
                  </td>
                  <td className="text-muted">{u.branch_ar ?? "—"}</td>
                  <td>{u.active ? <span className="badge-ok">{t(safe, "active")}</span> : <span className="badge-bad">{t(safe, "inactive")}</span>}</td>
                  <td className="text-end">
                    <div className="flex items-center justify-end gap-1.5">
                      {canEnterAs(u) ? <ImpersonateButton locale={safe} userId={u.id} name={u.name} /> : null}
                      <PermissionsModal
                        locale={safe} roles={roles} all={ALL_PERMISSIONS} mode="user" mine={mine} canDefineRoles={canDefineRoles}
                        user={{ id: u.id, name: u.name, email: u.email, role: u.role, perms, overrides: overrides.filter((o) => o.user_id === u.id) }}
                        label={t(safe, "edit_permissions")} variant="ghost"
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 md:hidden" data-list="users">
        {users.map((u) => {
          const perms = heldBy(u);
          return (
            <div key={u.id} className="card press-soft p-3" data-row>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1 text-sm font-medium">
                    {u.name}
                    {u.demo ? <span className="badge-muted">{t(safe, "demo_data")}</span> : null}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted" dir="ltr">{u.email}</div>
                  {/* His order, 13:10: a person reads by name and title, in the language of the screen. */}
                  {(() => { const title = safe === "ar" ? u.job_title_ar : u.job_title_en; return title ? <div className="mt-0.5 text-[11px] font-medium text-ink" data-testid={`job-title-${u.role}`}>{title}</div> : null; })()}
                  <div className="mt-0.5 text-[11px] text-muted">{u.branch_ar ?? "—"}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="badge-muted">{safe === "ar" ? u.role_ar ?? u.role : u.role_en ?? u.role}</span>
                  {u.active ? <span className="badge-ok">{t(safe, "active")}</span> : <span className="badge-bad">{t(safe, "inactive")}</span>}
                </div>
              </div>
              <details className="perm mt-2" data-testid={`perms-m-${u.role}`}>
                <summary>
                  <span className="perm-count" dir="ltr">{perms.length}/{ALL_PERMISSIONS.length}</span>
                  <span className="text-[11px] text-muted">{t(safe, "permissions")}</span>
                </summary>
                <PermissionList perms={perms} locale={safe} />
              </details>
              <div className={`mt-2 grid gap-2 ${canEnterAs(u) ? "grid-cols-2" : "grid-cols-1"}`}>
                {canEnterAs(u) ? <ImpersonateButton locale={safe} userId={u.id} name={u.name} wide /> : null}
                <PermissionsModal
                  locale={safe} roles={roles} all={ALL_PERMISSIONS} mode="user" mine={mine} canDefineRoles={canDefineRoles}
                  user={{ id: u.id, name: u.name, email: u.email, role: u.role, perms, overrides: overrides.filter((o) => o.user_id === u.id) }}
                  label={t(safe, "edit_permissions")} variant="ghost"
                />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
