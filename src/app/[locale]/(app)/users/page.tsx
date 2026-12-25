import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat } from "@/components/ui";
import { UserForm } from "@/components/UserForm";
import { num } from "@/lib/money";
import { ALL_PERMISSIONS, permissionsOf, type Permission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

// What each permission actually lets a person do, in his two languages. The role column says
// "owner"; this list says what that means, which is the only way to see that nothing is missing.
const PERM_LABELS: Record<Permission, { ar: string; en: string }> = {
  "pos.sell": { ar: "البيع على الكاشير", en: "Sell at the till" },
  "returns.create": { ar: "تسجيل المرتجعات", en: "Record returns" },
  "products.read": { ar: "عرض الأصناف", en: "View products" },
  "products.write": { ar: "إضافة وتعديل الأصناف", en: "Add and edit products" },
  "prices.write": { ar: "تعديل الأسعار", en: "Change prices" },
  "stock.receive": { ar: "استلام مخزون", en: "Receive stock" },
  "stock.adjust": { ar: "تسوية المخزون", en: "Adjust stock" },
  "shifts.own": { ar: "فتح وإغلاق ورديته", en: "Open and close his own shift" },
  "reports.branch": { ar: "تقارير الفرع", en: "Branch reports" },
  "reports.all": { ar: "تقارير كل الفروع", en: "Reports across all branches" },
  "users.manage": { ar: "إدارة المستخدمين والصلاحيات", en: "Manage users and roles" },
  "branches.manage": { ar: "إدارة الفروع", en: "Manage branches" },
  "audit.read": { ar: "قراءة سجل الحركات", en: "Read the audit log" },
  "settings.manage": { ar: "الإعدادات", en: "Manage settings" },
  "transfers.create": { ar: "إرسال تحويل بين الفروع", en: "Send a transfer" },
  "transfers.receive": { ar: "استلام تحويل", en: "Receive a transfer" },
  "purchases.manage": { ar: "المشتريات والموردين", en: "Purchases and suppliers" },
  "print.manage": { ar: "الطباعة والطابعات", en: "Printing and printers" },
};

function PermissionList({ role, locale }: { role: string; locale: Locale }) {
  const granted = permissionsOf(role as never);
  return (
    <ul className="perm-list" data-perm-count={`${granted.length}/${ALL_PERMISSIONS.length}`}>
      {ALL_PERMISSIONS.map((perm) => {
        const on = granted.includes(perm);
        return (
          <li key={perm} className={on ? "perm-on" : "perm-off"}>
            <span className="perm-mark" aria-hidden>{on ? "✓" : "—"}</span>
            <span>{PERM_LABELS[perm][locale === "ar" ? "ar" : "en"]}</span>
          </li>
        );
      })}
    </ul>
  );
}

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
                <td>
                  <details className="perm" data-testid={`perms-${u.role}`}>
                    <summary>
                      <span className="badge-muted">{t(safe, `role_${u.role}` as any)}</span>
                      <span className="perm-count" dir="ltr">{permissionsOf(u.role).length}/{ALL_PERMISSIONS.length}</span>
                    </summary>
                    <PermissionList role={u.role} locale={safe} />
                  </details>
                </td>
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
                <div className="mt-0.5 font-mono text-[11px] text-muted" dir="ltr">{u.email}</div>
                <div className="mt-0.5 text-[11px] text-muted">{u.branch_ar ?? "—"}</div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="badge-muted">{t(safe, `role_${u.role}` as any)}</span>
                {u.active ? <span className="badge-ok">{t(safe, "active")}</span> : <span className="badge-bad">{t(safe, "inactive")}</span>}
              </div>
            </div>
            <details className="perm mt-2" data-testid={`perms-m-${u.role}`}>
              <summary>
                <span className="perm-count" dir="ltr">{permissionsOf(u.role).length}/{ALL_PERMISSIONS.length}</span>
                <span className="text-[11px] text-muted">{t(safe, "permissions")}</span>
              </summary>
              <PermissionList role={u.role} locale={safe} />
            </details>
          </div>
        ))}
      </div>
    </>
  );
}
