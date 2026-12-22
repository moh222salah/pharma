import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat } from "@/components/ui";
import { UserForm } from "@/components/UserForm";
import { num } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function UsersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  await requirePage(safe, "users.manage");
  const users = await q<any>(
    `select u.id, u.email, u.name, u.role, u.active, u.demo, b.name_ar as branch_ar
       from users u left join branches b on b.id = u.branch_id
      where u.voided_at is null order by u.created_at`,
  );
  const branches = await q<{ id: string; name_ar: string }>(`select id, name_ar from branches where active and not is_test order by code`);

  const live = users.filter((u) => u.active);
  const roles = new Set(users.map((u) => u.role));

  return (
    <>
      <PageHeader title={t(safe, "users_title")} actions={<UserForm locale={safe} branches={branches} />} />
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "users_title")} value={num(users.length, safe)} icon="sales" index={0} />
        <Stat label={t(safe, "active")} value={num(live.length, safe)} tone="ok" index={1} />
        <Stat label={t(safe, "inactive")} value={num(users.length - live.length, safe)} tone={users.length - live.length ? "warn" : "ok"} index={2} />
        <Stat label={t(safe, "role")} value={num(roles.size, safe)} index={3} />
      </div>
            <ListTools target="users" placeholder={t(safe, "search_placeholder")} locale={safe} />
<div className="card hidden overflow-x-auto md:block">
        <table data-table="users" className="table min-w-[640px]">
          <thead><tr><th>{t(safe, "name")}</th><th>{t(safe, "email")}</th><th>{t(safe, "role")}</th><th>{t(safe, "branch")}</th><th>{t(safe, "status")}</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} data-row>
                <td>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {u.name}
                    {u.demo ? <span className="badge-muted">{t(safe, "demo_data")}</span> : null}
                  </span>
                </td>
                <td className="font-mono text-xs" dir="ltr">{u.email}</td>
                <td><span className="badge-muted">{t(safe, `role_${u.role}` as any)}</span></td>
                <td className="text-muted">{u.branch_ar ?? "—"}</td>
                <td>{u.active ? <span className="badge-ok">{t(safe, "active")}</span> : <span className="badge-bad">{t(safe, "inactive")}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 md:hidden" data-list="users">
        {users.map((u) => (
          <div key={u.id} className="card press-soft p-3" data-row>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1 text-sm font-medium">
                  {u.name}
                  {u.demo ? <span className="badge-muted">{t(safe, "demo_data")}</span> : null}
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-muted" dir="ltr">{u.email}</div>
                <div className="mt-0.5 text-[11px] text-muted">{u.branch_ar ?? "—"}</div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="badge-muted">{t(safe, `role_${u.role}` as any)}</span>
                {u.active ? <span className="badge-ok">{t(safe, "active")}</span> : <span className="badge-bad">{t(safe, "inactive")}</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
