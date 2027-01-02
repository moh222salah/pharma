import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat } from "@/components/ui";
import { TransferPanel } from "@/components/TransferPanel";
import { num } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function TransfersPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { locale } = await params;
  const { from: fromParam } = await searchParams;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "transfers.view");

  const branches = await q<{ id: string; name_ar: string; name_en: string }>(
    `select id, name_ar, name_en from branches where active and not is_test order by sort_index, code`,
  );
  // Coming from the availability screen with a branch already chosen: that branch is the source.
  const asked = fromParam && branches.some((b) => b.id === fromParam) ? fromParam : null;
  const fromBranch = (user.role === "owner" || user.role === "manager") && asked ? asked : user.branch_id ?? user.active_branch_id ?? branches[0]?.id;
  const stock = await q<any>(
    `select b.id as batch_id, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand,
            p.name_ar, p.sku
       from batches b join products p on p.id = b.product_id
      where p.active and b.branch_id = $1::uuid and b.qty_on_hand > 0 and (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)
      order by p.name_ar, b.expiry_date`,
    [fromBranch],
  );
  const transfers = await q<any>(
    `select t.id, t.number, t.status, t.sent_at, t.received_at, t.discrepancy,
            fb.name_ar as from_ar, tb.name_ar as to_ar,
            (select coalesce(sum(l.qty),0)::int from transfer_lines l where l.transfer_id = t.id) as qty
       from transfers t join branches fb on fb.id = t.from_branch join branches tb on tb.id = t.to_branch
      where ($1::uuid is null or t.from_branch = $1::uuid or t.to_branch = $1::uuid)
        and t.voided_at is null
      order by t.sent_at desc limit 40`,
    [user.role === "owner" ? user.active_branch_id ?? null : user.branch_id],
  );

  // What the list below adds up to, counted from the same rows it draws: how many are in
  // flight, how many landed, and the discrepancies that need a person.
  const inFlight = transfers.filter((t) => t.status === "sent").length;
  const received = transfers.filter((t) => t.status === "received").length;
  const gaps = transfers.filter((t) => Number(t.discrepancy ?? 0) !== 0).length;

  return (
    <>
      <PageHeader title={t(safe, "transfers_title")} subtitle={t(safe, "receive_transfer")} />
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "transfers_title")} value={num(transfers.length, safe)} hint={t(safe, "shown_total")} icon="stock" index={0} />
        <Stat label={t(safe, "status_sent")} value={num(inFlight, safe)} tone={inFlight ? "warn" : "ok"} icon="transfers" index={1} />
        <Stat label={t(safe, "status_received")} value={num(received, safe)} tone="ok" icon="check" index={2} />
        <Stat label={t(safe, "discrepancy_total")} hint={t(safe, "discrepancy_hint")} value={num(gaps, safe)} tone={gaps ? "bad" : "ok"} icon="audit" index={3} />
      </div>
      <TransferPanel
        locale={safe}
        branches={branches}
        stock={stock}
        transfers={transfers}
        defaultFrom={fromBranch ?? ""}
        myBranch={user.branch_id ?? null}
        isOwner={user.role === "owner"}
      />
    </>
  );
}
