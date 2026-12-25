import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { UserForm } from "@/components/UserForm";

export const dynamic = "force-dynamic";

export default async function UsersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  await requirePage(safe, "users.manage");
  const users = await q<any>(
    `select u.id, u.email, u.name, u.role, u.active, b.name_ar as branch_ar, b.name_en as branch_en
       from users u left join branches b on b.id = u.branch_id order by u.created_at`,
  );
  const branches = await q<{ id: string; name_ar: string }>(`select id, name_ar from branches where active order by code`);

  return (
    <>
      <PageHeader title={t(safe, "users_title")} actions={<UserForm locale={safe} branches={branches} />} />
      <section className="card card-pad">
        <div className="mb-3 flex items-center justify-between gap-2"><h2 className="h2">{t(safe, "users_title")}</h2><span className="badge-muted">{users.length}</span></div>
        {users.length ? <div className="table-wrap"><table className="table min-w-[640px]">
          <thead><tr><th>{t(safe, "name")}</th><th>{t(safe, "email")}</th><th>{t(safe, "role")}</th><th>{t(safe, "branch")}</th><th>{t(safe, "status")}</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td className="font-mono text-xs" dir="ltr">{u.email}</td>
                <td><span className="badge-muted">{t(safe, `role_${u.role}` as any)}</span></td>
                <td className="text-ink/60">{safe === "ar" ? (u.branch_ar ?? "—") : (u.branch_en ?? "—")}</td>
                <td>{u.active ? <span className="badge-ok">{t(safe, "active")}</span> : <span className="badge-bad">{t(safe, "inactive")}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table></div> : <div className="py-8 text-center text-sm" style={{ color: "var(--muted)" }}>{t(safe, "no_data")}</div>}
      </section>
    </>
  );
}
