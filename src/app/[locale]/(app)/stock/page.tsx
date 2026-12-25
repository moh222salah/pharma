import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat } from "@/components/ui";
import { egp } from "@/lib/money";
import { ReceiveForm } from "@/components/ReceiveForm";

export const dynamic = "force-dynamic";

export default async function StockPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "products.read");
  const branchId = user.role === "owner" ? null : user.branch_id;

  const totals = await q<any>(
    `select br.id, br.name_ar, br.name_en,
            coalesce(sum(b.qty_on_hand * coalesce(b.cost,0)),0)::text as stock_value,
            coalesce(sum(b.qty_on_hand),0)::int as units,
            count(*) filter (where b.qty_on_hand > 0 and b.expiry_date <= current_date + 90)::int as near_expiry
       from branches br left join batches b on b.branch_id = br.id
      where ($1::uuid is null or br.id = $1::uuid)
      group by br.id order by br.code`,
    [branchId],
  );
  const batches = await q<any>(
    `select b.id, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand, b.cost::text,
            p.name_ar, p.name_en, p.sku, br.name_ar as branch_ar, br.name_en as branch_en, (b.expiry_date - current_date) as days_left
       from batches b join products p on p.id = b.product_id join branches br on br.id = b.branch_id
      where ($1::uuid is null or b.branch_id = $1::uuid)
      order by b.expiry_date asc limit 300`,
    [branchId],
  );
  const products = await q<{ id: string; name_ar: string; name_en: string }>(`select id, name_ar, name_en from products where active order by name_ar`);
  const branches = await q<{ id: string; name_ar: string; name_en: string }>(`select id, name_ar, name_en from branches where active and ($1::uuid is null or id = $1::uuid) order by code`, [branchId]);

  return (
    <>
      <PageHeader
        title={t(safe, "stock_title")}
        actions={can(user.role, "stock.receive") ? <ReceiveForm locale={safe} products={products} branches={branches} defaultBranch={branchId ?? branches[0]?.id} /> : null}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {totals.map((b) => (
          <Stat key={b.id} label={safe === "ar" ? b.name_ar : b.name_en} value={egp(b.stock_value, safe)}
                hint={`${b.units} ${t(safe, "quantity")} · ${b.near_expiry} ${t(safe, "near_expiry")}`} />
        ))}
      </div>
      <section className="card card-pad mt-4">
        <div className="mb-3 flex items-center justify-between gap-2"><div><h2 className="h2">{t(safe, "batch_no")}</h2><p className="form-hint">{t(safe, "expiry")} · {t(safe, "stock_left")}</p></div><span className="badge-muted">{batches.length}</span></div>
        <div className="table-wrap">
        {batches.length ? (
          <table className="table min-w-[720px]">
            <thead>
              <tr>
                <th>{t(safe, "name_ar")}</th><th>{t(safe, "batch_no")}</th><th>{t(safe, "expiry")}</th>
                <th>{t(safe, "branch")}</th><th className="text-end">{t(safe, "stock_left")}</th><th className="text-end">{t(safe, "cost")}</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id}>
                  <td>{safe === "ar" ? b.name_ar : b.name_en} <span className="text-xs text-ink/40">{b.sku}</span></td>
                  <td className="font-mono text-xs">{b.batch_no}</td>
                  <td>
                    <span className={Number(b.days_left) < 30 ? "badge-bad" : Number(b.days_left) <= 90 ? "badge-warn" : "badge-muted"}>
                      {b.expiry_date}
                    </span>
                  </td>
                  <td className="text-ink/60">{safe === "ar" ? b.branch_ar : b.branch_en}</td>
                  <td className="text-end tabular-nums">{b.qty_on_hand}</td>
                  <td className="text-end tabular-nums text-ink/60">{b.cost ? egp(b.cost, safe) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "no_data")} /></div>}
        </div>
      </section>
    </>
  );
}
