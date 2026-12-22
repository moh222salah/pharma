import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty } from "@/components/ui";
import { egp } from "@/lib/money";
import { CustomerPanel } from "@/components/CustomerPanel";

export const dynamic = "force-dynamic";

export default async function CustomersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  await requirePage(safe, "pos.sell");

  const customers = await q<any>(
    `select c.id, c.name, c.phone,
            coalesce((select sum(case when l.kind = 'charge' then l.amount else -l.amount end)
                        from customer_ledger l where l.customer_id = c.id), 0)::text as balance,
            (select count(*)::int from sales s where s.customer_id = c.id) as invoices,
            (select max(s.created_at) from sales s where s.customer_id = c.id) as last_at
       from customers c order by c.name limit 500`,
  );
  const owing = customers.reduce((sum, c) => sum + Math.max(0, Number(c.balance)), 0);

  return (
    <>
      <PageHeader
        title={t(safe, "customers_title")}
        subtitle={`${t(safe, "receivables")} ${egp(owing, safe)}`}
        actions={<CustomerPanel locale={safe} />}
      />
            <ListTools target="customers" placeholder={t(safe, "search_placeholder")} locale={safe} />
<div className="card overflow-x-auto">
        {customers.length ? (
          <table data-table="customers" className="table min-w-[620px]">
            <thead>
              <tr>
                <th>{t(safe, "name")}</th>
                <th>{t(safe, "customer_phone")}</th>
                <th className="text-end">{t(safe, "prescriptions")}</th>
                <th className="text-end">{t(safe, "balance")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} data-testid={`customer-${c.id}`}>
                  <td className="font-medium">{c.name}</td>
                  <td className="tabular-nums text-muted">{c.phone ?? "—"}</td>
                  <td className="text-end tabular-nums">{c.invoices}</td>
                  <td className={`text-end tabular-nums ${Number(c.balance) > 0 ? "font-semibold text-warn" : "text-muted"}`}>
                    <span data-testid={`balance-${c.id}`}>{egp(Number(c.balance), safe)}</span>
                  </td>
                  <td className="text-end"><CustomerPanel locale={safe} customer={{ id: c.id, name: c.name, balance: Number(c.balance) }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-6"><Empty text={t(safe, "no_customers")} /></div>
        )}
      </div>
    </>
  );
}
