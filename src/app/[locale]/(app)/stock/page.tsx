import { FormArt } from "@/components/FormArt";
import Link from "next/link";
import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat, MoneyValue } from "@/components/ui";
import { BranchCard } from "@/components/BranchCards";
import { egp, num } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { ReceiveForm } from "@/components/ReceiveForm";
import { OpeningStock } from "@/components/OpeningStock";

export const dynamic = "force-dynamic";

export default async function StockPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; f?: string }>;
}) {
  const { locale } = await params;
  const { q: focus, f } = await searchParams;
  const expiry = f === "near" || f === "expired" ? f : null;
  const focusName = (focus ?? "").trim().slice(0, 80) || null;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "stock.view");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;

  const totals = await q<any>(
    `select br.id, br.name_ar,
            coalesce(sum(b.qty_on_hand * coalesce(b.cost,0)),0)::text as stock_value,
            coalesce(sum(b.qty_on_hand),0)::int as units,
            count(*) filter (where b.qty_on_hand > 0 and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 90)::int as near_expiry
       from branches br
       left join batches b on b.branch_id = br.id
       left join products p on p.id = b.product_id and p.active
      where ($1::uuid is null or br.id = $1::uuid) and not br.is_test and (b.id is null or p.id is not null)
      group by br.id order by br.code`,
    [branchId],
  );
  const batches = await q<any>(
    `select b.id, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand, b.cost::text,
            p.name_ar, p.sku, br.name_ar as branch_ar, (b.expiry_date - (now() at time zone 'Africa/Cairo')::date) as days_left
       from batches b join products p on p.id = b.product_id join branches br on br.id = b.branch_id and ($1::uuid is not null or not br.is_test)
      where p.active and ($1::uuid is null or b.branch_id = $1::uuid)
        and ($2::text is null or p.name_ar ilike '%' || $2 || '%')
        and ($3::text is null
             or (b.qty_on_hand > 0 and $3 = 'expired' and b.expiry_date < (now() at time zone 'Africa/Cairo')::date)
             or (b.qty_on_hand > 0 and $3 = 'near' and b.expiry_date >= (now() at time zone 'Africa/Cairo')::date
                 and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 90))
      order by b.expiry_date asc limit 300`,
    [branchId, focusName, expiry],
  );
  const products = await q<{ id: string; name_ar: string }>(`select id, name_ar from products where active order by name_ar`);
  const branches = await q<{ id: string; name_ar: string }>(`select id, name_ar from branches where active and not is_test order by sort_index, code`);

  return (
    <>
      <PageHeader
        title={t(safe, "stock_title")}
        metrics={[
          { label: t(safe, "units"), value: num(totals.reduce((n: number, r: any) => n + Number(r.units ?? 0), 0), safe) },
          /* A counted shelf whose cost has not arrived is unpriced, not worthless. The header
             said «0.00 ج.م» over 362,604 units, which reads as a shop worth nothing. */
          {
            label: t(safe, "branch_stock_value"),
            value:
              Number(totals.reduce((n: number, r: any) => n + Number(r.stock_value ?? 0), 0)) === 0 &&
              Number(totals.reduce((n: number, r: any) => n + Number(r.units ?? 0), 0)) > 0
                ? t(safe, "stock_unpriced")
                : egp(totals.reduce((n: number, r: any) => n + Number(r.stock_value ?? 0), 0), safe),
          },
          { label: t(safe, "near_expiry"), value: num(totals.reduce((n: number, r: any) => n + Number(r.near_expiry ?? 0), 0), safe) },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link className="btn-ghost btn-sm" href={`/${safe}/availability`}>{t(safe, "nav_availability")}</Link>
            {can(user, "stock.receive") ? <ReceiveForm locale={safe} products={products} branches={branches} defaultBranch={branchId ?? branches[0]?.id} /> : null}
          </div>
        }
      />

      {can(user, "settings.manage") ? (
        <details className="mb-3">
          <summary className="card flex min-h-[48px] cursor-pointer items-center gap-2 px-4 text-sm font-semibold">{t(safe, "opening_title")}</summary>
          <div className="mt-2">
          <OpeningStock labels={{
            title: t(safe, "opening_title"), sub: t(safe, "opening_sub"), qty: t(safe, "qty"),
            open: t(safe, "opening_run"), warn: t(safe, "opening_warn"), file: t(safe, "opening_file"),
            dry: t(safe, "opening_dry"), rejected: t(safe, "opening_rejected"), commit: t(safe, "opening_commit"),
            done: t(safe, "opening_done"), failed: t(safe, "opening_failed"),
          }} />
          </div>
        </details>
      ) : null}

      {/* Arriving from a name on the home screen, the list says why it is short and how to get
          the whole shelf back. A filtered table with no explanation reads as missing data. */}
      {focusName ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm">
          <span className="text-muted">{t(safe, "filtered_to")}</span>
          <span className="font-semibold">{focusName}</span>
          <Link href={`/${safe}/stock`} className="btn-ghost btn-sm ms-auto">{t(safe, "show_all")}</Link>
        </div>
      ) : null}
      {(() => {
        const money = can(user, "reports.branch");
        const biggest = Math.max(1, ...totals.map((b) => (money ? Number(b.stock_value) : Number(b.units))));
        const all = {
          value: totals.reduce((sum, b) => sum + Number(b.stock_value), 0),
          units: totals.reduce((sum, b) => sum + Number(b.units), 0),
          near: totals.reduce((sum, b) => sum + Number(b.near_expiry), 0),
        };
        /* A counted shelf whose cost has not arrived is unpriced, not worthless: 61,600 units at
           0.00 ج.م would read as an empty shop. The quantity is real, so the card says what it
           knows and names what it is waiting for. */
        /* Two different zeros, and neither is a price. A branch holding units whose cost has not
           arrived is unpriced; a branch holding nothing has nothing to value and says so. Only a
           branch with a real cost prints a currency figure. */
        const valueNode = (value: string | number, units: string | number) =>
          Number(units) === 0
            ? <span className="text-sm text-muted" title={t(safe, "stock_empty_branch_hint")}>{t(safe, "stock_empty_branch")}</span>
            : Number(value) === 0
              ? <span className="text-sm text-muted" title={t(safe, "stock_unpriced_hint")}>{t(safe, "stock_unpriced")}</span>
              : <MoneyValue amount={String(value)} locale={safe} />;
        return (
          <div className="grid gap-3 sm:grid-cols-3">
            {totals.map((b, i) => {
              const shown = money ? Number(b.stock_value) : Number(b.units);
              /* A share of an unpriced shelf is not a fact: every card would read 0% while holding
                 60,500 units. The card carries a share only when the figure behind it is real. */
              const priced = !money || shown > 0;
              return (
                <BranchCard
                  key={b.id}
                  index={i}
                  title={b.name_ar}
                  value={money ? valueNode(b.stock_value, b.units) : num(b.units, safe)}
                  share={priced ? shown / biggest : 0}
                  showShare={priced}
                  metrics={[
                    { label: t(safe, "quantity"), value: num(b.units, safe) },
                    {
                      label: t(safe, "near_expiry"),
                      value: num(b.near_expiry, safe),
                      tone: Number(b.near_expiry) > 0 ? "warn" : "ok",
                    },
                  ]}
                />
              );
            })}
            {user.role === "owner" && totals.length > 1 ? (
              <BranchCard
                index={totals.length}
                title={t(safe, "all_branches")}
                value={valueNode(all.value, all.units)}
                share={1}
                showShare={false}
                metrics={[
                  { label: t(safe, "quantity"), value: num(all.units, safe) },
                  { label: t(safe, "near_expiry"), value: num(all.near, safe), tone: all.near > 0 ? "warn" : "ok" },
                ]}
                note={t(safe, "total_all_branches")}
              />
            ) : null}
          </div>
        );
      })()}
      <nav className="mb-2 mt-4 flex flex-wrap gap-1.5" data-testid="stock-expiry-filter">
        {([[null, "all_items"], ["near", "near_expiry"], ["expired", "branch_expired"]] as const).map(([value, label]) => (
          <Link key={label} scroll={false} aria-current={expiry === value ? "page" : undefined}
                href={`/${safe}/stock${value || focusName ? `?${new URLSearchParams({ ...(focusName ? { q: focusName } : {}), ...(value ? { f: value } : {}) })}` : ""}`}
                className={`btn btn-sm min-h-11 border ${expiry === value ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-ink"}`}>
            {t(safe, label)}
          </Link>
        ))}
      </nav>
      {/* A new filter brings a new set of rows, so the list tools start over with them. */}
      <ListTools key={expiry ?? "all"} target="stock" placeholder={t(safe, "search_placeholder")} locale={safe} />
<section className="card mt-4 overflow-hidden">
      {/* The block is named once, the way the ledger and the sales list are: the shelf and the
          count of rows it is showing. */}
      <div className="activity-head">
        <h2 className="h2">{t(safe, "stock_title")}</h2>
        <span className="text-xs tabular-nums text-muted">{num(batches.length, safe)}</span>
      </div>
      <div className="hidden overflow-x-auto md:block">
        {batches.length ? (
          <table data-table="stock" className="table min-w-[720px]">
            <thead>
              <tr>
                <th>{t(safe, "name_ar")}</th><th>{t(safe, "batch_no")}</th><th>{t(safe, "expiry")}</th>
                <th>{t(safe, "branch")}</th><th className="text-end">{t(safe, "stock_left")}</th>
                {can(user, "reports.branch") ? <th className="text-end">{t(safe, "cost")}</th> : null}
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id} data-row>
                  <td>
                    <div className="flex items-center gap-3">
                      <FormArt names={[b.name_ar]} />
                      <div className="min-w-0">
                        <div className="font-medium leading-snug">{b.name_ar}</div>
                        <div className="font-mono text-[11px] text-muted">{b.sku}</div>
                      </div>
                    </div>
                  </td>
                  <td className="font-mono text-xs">{b.batch_no}</td>
                  <td>
                    {/* A batch with no expiry on file says so: an empty coloured dot reads as a
                        date the reader failed to see. */}
                    <span className={!b.expiry_date ? "badge-muted" : Number(b.days_left) < 30 ? "badge-bad" : Number(b.days_left) <= 90 ? "badge-warn" : "badge-muted"}>
                      {b.expiry_date ? fmtDate(b.expiry_date) : t(safe, "no_expiry")}
                    </span>
                  </td>
                  <td className="text-muted">{b.branch_ar}</td>
                  <td className="text-end tabular-nums">{b.qty_on_hand}</td>
                  <td className="text-end tabular-nums text-muted">
                    {can(user, "reports.branch") && Number(b.cost) > 0 ? egp(b.cost, safe) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "empty_checked")} /></div>}
      </div>

      {/* On a phone the row leads with the item, the quantity and the price. */}
      <div className="space-y-2 p-3 md:hidden" data-list="stock">
        {batches.map((b) => (
          <div key={b.id} data-row className="card press-soft p-3">
            <div className="flex items-start justify-between gap-3">
              <FormArt names={[b.name_ar]} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium leading-snug">{b.name_ar}</div>
                <div className="mt-0.5 text-[11px] text-muted">{b.branch_ar}</div>
              </div>
              <div className="text-end">
                <div className="text-base font-semibold tabular-nums">{b.qty_on_hand}</div>
                <div className="text-[11px] tabular-nums text-muted">
                  {can(user, "reports.branch") && b.cost ? egp(b.cost, safe) : ""}
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className={!b.expiry_date ? "badge-muted" : Number(b.days_left) < 30 ? "badge-bad" : Number(b.days_left) <= 90 ? "badge-warn" : "badge-muted"}>
                {b.expiry_date ? fmtDate(b.expiry_date) : t(safe, "no_expiry")}
              </span>
              <details className="text-[11px] text-muted">
                <summary className="press-soft flex min-h-11 cursor-pointer items-center">{t(safe, "details_full")}</summary>
                <div className="mt-1 font-mono">{b.sku} · {b.batch_no}</div>
              </details>
            </div>
          </div>
        ))}
      </div>
      </section>
    </>
  );
}
