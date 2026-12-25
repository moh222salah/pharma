import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat } from "@/components/ui";
import { fmtDateTime } from "@/lib/dates";
import { num } from "@/lib/money";

export const dynamic = "force-dynamic";

/** Every movement of every batch, read from the rows the cashier writes: sales, returns, receipts,
   transfers, adjustments. Nothing here is derived or estimated. */
export default async function MovementsPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ kind?: string }>;
}) {
  const { locale } = await params;
  const { kind } = await searchParams;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "movements.view");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;
  const filter = ["sale", "return", "receive", "transfer_in", "transfer_out", "adjust"].includes(kind ?? "") ? kind : null;

  const rows = await q<{ id: string; kind: string; qty: number; created_at: string; batch_no: string | null; product: string; user_name: string | null; ref_type: string | null }>(
    `select m.id, m.kind, m.qty, m.created_at, b.batch_no, p.name_${safe} as product, u.name as user_name, m.ref_type
       from stock_movements m
       join products p on p.id = m.product_id
       left join batches b on b.id = m.batch_id
       left join users u on u.id = m.created_by
      where ($1::uuid is null or m.branch_id = $1::uuid) and ($2::text is null or m.kind = $2::text)
      order by m.created_at desc limit 200`,
    [branchId, filter],
  );
  const totals = await q<{ kind: string; n: number; qty: number }>(
    `select kind, count(*)::int as n, coalesce(sum(qty),0)::int as qty from stock_movements
      where ($1::uuid is null or branch_id = $1::uuid) group by kind order by n desc`,
    [branchId],
  );

  return (
    <>
      <PageHeader title={t(safe, "movements_title")} subtitle={t(safe, "movements_sub")} />
      <div className="mb-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {totals.map((s) => (
          <Stat key={s.kind} label={t(safe, `mv_${s.kind}` as "mv_sale")} value={num(s.n, safe)}
                hint={`\u2066${s.qty > 0 ? "+" : ""}${s.qty}\u2067`} />
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {[null, "sale", "return", "receive", "transfer_in", "transfer_out", "adjust"].map((k) => (
          <a key={k ?? "all"} href={k ? `?kind=${k}` : "?"}
             className={`btn btn-sm border ${filter === k ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-ink"}`}>
            {k ? t(safe, `mv_${k}` as "mv_sale") : t(safe, "all_items")}
          </a>
        ))}
      </div>
      {rows.length ? (
        <div className="card overflow-hidden">
          <table className="w-full text-[12.5px]">
            <thead className="bg-surface-2 text-[11px] text-muted">
              <tr>
                <th className="p-2 text-start">{t(safe, "when")}</th>
                <th className="p-2 text-start">{t(safe, "product")}</th>
                <th className="p-2 text-start">{t(safe, "batch")}</th>
                <th className="p-2 text-start">{t(safe, "movement_kind")}</th>
                <th className="p-2 text-end">{t(safe, "qty")}</th>
                <th className="p-2 text-start">{t(safe, "user")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="p-2 tabular-nums text-muted" dir="ltr">{fmtDateTime(new Date(r.created_at))}</td>
                  <td className="p-2">{r.product}</td>
                  <td className="p-2 tabular-nums text-muted" dir="ltr">{r.batch_no ?? "—"}</td>
                  <td className="p-2">{t(safe, `mv_${r.kind}` as "mv_sale")}</td>
                  <td className={`p-2 text-end tabular-nums ${r.qty < 0 ? "text-danger" : "text-success"}`} dir="ltr">{`\u2066${r.qty > 0 ? "+" : ""}${r.qty}\u2067`}</td>
                  <td className="p-2 text-muted">{r.user_name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty text={t(safe, "empty_checked")} />}
    </>
  );
}
