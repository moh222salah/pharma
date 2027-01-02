import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat } from "@/components/ui";
import { AvailabilityPanel } from "@/components/AvailabilityPanel";
import { num } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function AvailabilityPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "availability.view");

  const branches = await q<{ id: string; name_ar: string }>(
    `select id, name_ar from branches where active and not is_test order by sort_index, code`,
  );
  // A starting set so the screen is useful before anyone types: what is running low here.
  // The shelf this screen speaks about: the user's branch, or the first branch for an owner
  // who is not tied to one. Without a branch the numbers would all read zero and mean nothing.
  const shelfBranch = user.branch_id ?? user.active_branch_id ?? branches[0]?.id ?? null;
  // What is running out here, and what that actually means: sellable units, expired units,
  // and the nearest expiry left on the shelf. Items this branch never stocks are not low
  // stock, so they stay out.
  const lowHere = await q<any>(
    `select p.id, p.name_ar, p.sku,
            coalesce(sum(b.qty_on_hand) filter (where (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)), 0)::int as sellable,
            coalesce(sum(b.qty_on_hand) filter (where b.expiry_date < (now() at time zone 'Africa/Cairo')::date), 0)::int as expired,
            min(b.expiry_date) filter (where b.qty_on_hand > 0 and (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)) as nearest_expiry
       from products p
       left join batches b on b.product_id = p.id and b.branch_id = $1::uuid
      where p.active
      group by p.id, p.name_ar, p.sku
      having count(b.id) > 0
         and coalesce(sum(b.qty_on_hand) filter (where (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)), 0) <= 5
      order by sellable asc, p.name_ar
      limit 10`,
    [shelfBranch],
  );

  // The screen opens on the catalogue with its branch split, so the page has an answer on it
  // before anyone types, and a manager on a laptop sees the whole shop at once.
  const initial = await q<any>(
    `select p.id, p.sku, p.name_ar, p.name_en,
            coalesce(sum(x.available), 0)::int as total,
            coalesce(json_agg(json_build_object(
                       'branch_id', br.id, 'branch', br.name_ar, 'code', br.code,
                       'available', x.available, 'expired', x.expired,
                       'nearest_expiry', x.nearest)
                     order by x.available desc, br.code)
                     filter (where x.available > 0 or x.expired > 0), '[]') as branches
       from products p
       cross join branches br
       left join lateral (
         select coalesce(sum(b.qty_on_hand) filter (where (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)), 0)::int as available,
                coalesce(sum(b.qty_on_hand) filter (where b.expiry_date < (now() at time zone 'Africa/Cairo')::date), 0)::int as expired,
                min(b.expiry_date) filter (where b.qty_on_hand > 0 and (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)) as nearest
           from batches b
          where b.product_id = p.id and b.branch_id = br.id
       ) x on true
      where p.active and br.active and not br.is_test
      group by p.id
      order by total desc, p.name_ar
      limit 24`,
  );

  const expiredHere = lowHere.reduce((n, p) => n + Number(p.expired ?? 0), 0);

  return (
    <>
      <PageHeader title={t(safe, "availability_title")} subtitle={t(safe, "availability_sub")} />
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <Stat label={t(safe, "low_stock_list")} value={num(lowHere.length, safe)} tone={lowHere.length ? "warn" : "ok"} icon="availability" index={0} />
        <Stat label={t(safe, "branch_expired")} value={num(expiredHere, safe)} tone={expiredHere ? "bad" : "ok"} index={1} />
        <Stat label={t(safe, "branch")} value={num(branches.length, safe)} index={2} />
        <Stat label={t(safe, "availability_title")} value={num(initial.length, safe)} hint={t(safe, "shown_total")} index={3} />
      </div>
      <AvailabilityPanel
        locale={safe}
        branches={branches}
        myBranch={user.branch_id ?? null}
        canTransfer={user.role === "owner" || user.role === "manager"}
        suggestions={lowHere} initial={initial} branchName={branches.find((b) => b.id === shelfBranch)?.name_ar ?? null}
      />
    </>
  );
}
