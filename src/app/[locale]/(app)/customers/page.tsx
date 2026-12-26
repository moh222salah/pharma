import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat } from "@/components/ui";
import { egp, num } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { CustomerPanel } from "@/components/CustomerPanel";

export const dynamic = "force-dynamic";

export default async function CustomersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  await requirePage(safe, "customers.view");

  const customers = await q<any>(
    `select c.id, c.name, c.phone, c.notes,
            coalesce((select sum(case when l.kind = 'charge' then l.amount else -l.amount end)
                        from customer_ledger l where l.customer_id = c.id), 0)::text as balance,
            (select count(*)::int from sales s where s.customer_id = c.id) as invoices,
            (select max(s.created_at) from sales s where s.customer_id = c.id) as last_at
       from customers c where c.active order by c.name limit 500`,
  );
  const owing = customers.reduce((sum, c) => sum + Math.max(0, Number(c.balance)), 0);

  const debtors = customers.filter((c) => Number(c.balance) > 0);

  return (
    <>
      <PageHeader
        title={t(safe, "customers_title")}
        subtitle={`${t(safe, "receivables")} ${egp(owing, safe)}`}
        actions={<CustomerPanel locale={safe} />}
      />
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "customers_title")} value={num(customers.length, safe)} icon="sales" index={0} />
        <Stat label={t(safe, "receivables")} value={egp(owing, safe)} tone={owing > 0 ? "warn" : "ok"} icon="sales" index={1} />
        <Stat label={t(safe, "balance")} value={num(debtors.length, safe)} hint={t(safe, "debtors_hint")} icon="customers" index={2} />
        <Stat label={t(safe, "today_count")} value={num(customers.reduce((n, c) => n + Number(c.invoices), 0), safe)} icon="sales" index={3} />
      </div>
            <ListTools target="customers" placeholder={t(safe, "search_placeholder")} locale={safe} />
<section className="card mt-1 hidden overflow-hidden md:block">
        {/* The block is named once, the way the shelf and the ledger are: who is on it and how many. */}
        <div className="activity-head">
          <h2 className="h2">{t(safe, "customers_title")}</h2>
          <span className="text-xs tabular-nums text-muted">{num(customers.length, safe)}</span>
        </div>
        <div className="overflow-x-auto">
        {customers.length ? (
          <table data-table="customers" className="table min-w-[620px]">
            <thead>
              <tr>
                <th>{t(safe, "name")}</th>
                <th>{t(safe, "customer_phone")}</th>
                <th className="text-end">{t(safe, "today_count")}</th>
                <th className="text-end">{t(safe, "balance")}</th>
                <th>{t(safe, "last_visit")}</th>
                <th>{t(safe, "action")}</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} data-row data-testid={`customer-${c.id}`}>
                  <td className="font-medium">
                    <span className="inline-flex flex-wrap items-center gap-1">
                      {c.name}
                      {c.notes ? <span className="badge-muted">{t(safe, "demo_data")}</span> : null}
                    </span>
                  </td>
                  <td className="tabular-nums text-muted">{c.phone ?? "—"}</td>
                  <td className="text-end tabular-nums">{c.invoices}</td>
                  <td className={`text-end tabular-nums ${Number(c.balance) > 0 ? "font-semibold text-warn" : "text-muted"}`}>
                    <span data-testid={`balance-${c.id}`}>{egp(Number(c.balance), safe)}</span>
                  </td>
                  <td className="whitespace-nowrap text-xs text-muted">{c.last_at ? fmtDate(c.last_at) : t(safe, "never")}</td>
                  <td className="text-end"><CustomerPanel locale={safe} customer={{ id: c.id, name: c.name, balance: Number(c.balance) }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-6"><Empty text={t(safe, "no_customers")} /></div>
        )}
        </div>
      </section>

      <div className="space-y-2 md:hidden" data-list="customers">
        {customers.map((c) => (
          <div key={c.id} className="card press-soft p-3" data-row>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1 text-sm font-medium">
                  {c.name}
                  {c.notes ? <span className="badge-muted">{t(safe, "demo_data")}</span> : null}
                </div>
                <div className="mt-0.5 text-[11px] tabular-nums text-muted">{c.phone ?? "—"}</div>
              </div>
              <div className="shrink-0 text-end">
                <div className="text-[11px] text-muted">{t(safe, "balance")}</div>
                <div className={`text-sm font-semibold tabular-nums ${Number(c.balance) > 0 ? "text-warn" : "text-muted"}`}>
                  {egp(Number(c.balance), safe)}
                </div>
                <div className="text-[11px] text-muted">{num(c.invoices, safe)} {t(safe, "today_count")}</div>
                <div className="text-[11px] text-muted">{t(safe, "last_visit")} · {c.last_at ? fmtDate(c.last_at) : t(safe, "never")}</div>
              </div>
            </div>
            <div className="mt-2 flex justify-end">
              <CustomerPanel locale={safe} customer={{ id: c.id, name: c.name, balance: Number(c.balance) }} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
