import Link from "next/link";
import { fmtDate, fmtTime } from "@/lib/dates";
import { q, one } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { can, ownRecordsOnly } from "@/lib/rbac";
import { viewPerm } from "@/lib/permissions";
import { RefreshButton } from "@/components/RefreshButton";
import { NeedsTicker } from "@/components/NeedsTicker";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat, Empty, MoneyValue, MoneyStat } from "@/components/ui";
import { ScrollReveal } from "@/components/ScrollReveal";
import { egp } from "@/lib/money";
import { Icon } from "@/components/Icon";
import { Donut, HourColumns, TrendChart } from "@/components/charts";
import { InvoiceList, NeedsDoors, ShowMore, type SaleRow } from "@/components/HomeInteractive";

export const dynamic = "force-dynamic";

/** Cash plus cards does not always equal the day: the rest is what it is, named. */
function notCashOrCard(locale: Locale, totals: { credit?: string; wallet?: string } | null) {
  const parts: string[] = [];
  const credit = Number(totals?.credit ?? 0);
  const wallet = Number(totals?.wallet ?? 0);
  if (credit > 0) parts.push(`${locale === "ar" ? "آجل" : "credit"} ${egp(totals!.credit!, locale)}`);
  if (wallet > 0) parts.push(`${locale === "ar" ? "محفظة" : "wallet"} ${egp(totals!.wallet!, locale)}`);
  return parts.length ? parts.join(" · ") : undefined;
}

export default async function TodayPage({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  // The window the two time charts read. It is a real query parameter, so the range control
  // re-queries the server rather than redrawing the same seven days with a new label.
  const asked = Number((await searchParams)?.days ?? 7);
  const days = asked === 14 || asked === 30 ? asked : 7;
  const user = await requirePage(safe, "today.view");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;
  // A cashier's home is his own figures: the same rule the sales list follows.
  const ownId = ownRecordsOnly(user) ? user.id : null;
  // A cashier's day is the drawer he is standing at: his own takings on his own open shift, not the
  // branch's and not his own across shifts. No open shift means no takings yet, and the screen says
  // that honestly instead of showing someone else's money.
  const ownShift = ownId
    ? (await one<{ id: string }>(
        `select id from shifts where user_id = $1 and status = 'open' and voided_at is null limit 1`, [ownId]))?.id ?? null
    : null;
  // Stock figures and the expiry lists belong to the branch manager and the owner.
  const seesStock = can(user, "stock.view");
  const seesExpiry = can(user, "expiry.view");

  const totals = await one<{ total: string; count: string; cash: string; card: string; credit: string; wallet: string }>(
    `select coalesce(sum(s.total),0)::text as total, count(*)::text as count,
            coalesce(sum(case when sp.method='cash' then sp.amount end),0)::text as cash,
            coalesce(sum(case when sp.method='card' then sp.amount end),0)::text as card,
            coalesce(sum(case when sp.method='credit' then sp.amount end),0)::text as credit,
            coalesce(sum(case when sp.method='wallet' then sp.amount end),0)::text as wallet
       from sales s left join sale_payments sp on sp.sale_id = s.id
      where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and ($2::uuid is null or s.cashier_id = $2::uuid)
        and ($3::uuid is null or s.shift_id = $3::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)`,
    [branchId, ownId, ownShift],
  );

  const hourly = await q<{ hour: number; total: string; count: number }>(
    `select extract(hour from s.created_at at time zone 'Africa/Cairo')::int as hour,
            sum(s.total)::text as total, count(*)::int as count
       from sales s
      where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and ($2::uuid is null or s.cashier_id = $2::uuid)
        and ($3::uuid is null or s.shift_id = $3::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      group by 1 order by 1`,
    [branchId, ownId, ownShift],
  );
  // Every hour that holds money is on the axis. The chart used to show a ten-hour window,
  // which quietly left out the small hours when a day had sales there: the bars no longer
  // summed to the day, and a chart that does not add up is a chart that lies.
  const first = hourly.length ? Math.min(...hourly.map((h) => h.hour)) : 9;
  const last = hourly.length ? Math.max(...hourly.map((h) => h.hour)) : 17;
  const hours = Array.from({ length: last - first + 1 }, (_, i) => {
    const hour = first + i;
    const row = hourly.find((h) => h.hour === hour);
    return {
      hour, value: Number(row?.total ?? 0), count: Number(row?.count ?? 0),
      amountText: egp(row?.total ?? 0, safe),
      title: `${hour}:00 · ${egp(row?.total ?? 0, safe)} · ${row?.count ?? 0}`,
    };
  });
  const other = Math.max(0, Number(totals?.total ?? 0) - Number(totals?.cash ?? 0) - Number(totals?.card ?? 0));

  const recent = await q(
    `select s.id, s.receipt_no, s.serial_no, s.total::text, s.created_at, s.created_offline, s.status, b.name_${safe} as branch_ar,
            (select string_agg(distinct sp.method, '+') from sale_payments sp where sp.sale_id = s.id) as methods
       from sales s left join users u on u.id = s.cashier_id left join branches b on b.id = s.branch_id
      where ($1::uuid is null or s.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      order by s.created_at desc limit 20`,
    [branchId],
  );
  // The list filters on how the money arrived, so each row carries the method that settled it.
  // A sale split across methods is not one of the two clean cases: it is named "other".
  const recentRows: SaleRow[] = recent.map((s: any) => ({
    id: s.id,
    serial: s.receipt_no ?? s.serial_no ?? "—",
    time: fmtTime(s.created_at),
    branch: s.branch_ar,
    totalText: egp(s.total, safe),
    offline: Boolean(s.created_offline),
    method: s.methods === "cash" ? "cash" : s.methods === "card" ? "card" : "other",
    state: s.status === "void" ? "void" : (s.methods ?? "").includes("credit") ? "credit" : "paid",
  }));

  const nearExpiry = await q(
    `select p.name_${safe} as name_ar, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand, (b.expiry_date - (now() at time zone 'Africa/Cairo')::date) as days_left
       from batches b join products p on p.id = b.product_id
      where p.active and b.qty_on_hand > 0 and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 90
        and ($1::uuid is null or b.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = b.branch_id and tb.is_test)
      order by b.expiry_date asc limit 12`,
    [branchId],
  );

  const lowStock = await q(
    `select p.name_${safe} as name_ar, p.min_stock, coalesce(sum(b.qty_on_hand),0)::int as stock
       from products p left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
      where p.active and p.min_stock > 0
        and not exists (select 1 from branches tb where tb.id = b.branch_id and tb.is_test)
      group by p.id having coalesce(sum(b.qty_on_hand),0) <= p.min_stock
      order by stock asc limit 12`,
    [branchId],
  );

  // His own day, across every drawer he opened today: the shift figure answers "this drawer",
  // this one answers "my day", so a cashier who has just opened a shift does not land on zeros.
  const ownDay = ownId
    ? Number((await one<{ total: string }>(
        `select coalesce(sum(s.total),0)::text as total
           from sales s
          where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
            and s.status <> 'void' and s.cashier_id = $1::uuid
            and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)`,
        [ownId]))?.total ?? 0)
    : null;
  // Yesterday is compared at the same hours of the day, not as a finished day: a morning figure
  // against a full day always looks like a collapse. Before the shop's day has begun (the first
  // hours after midnight) there is no same-hours window worth comparing, so the card names
  // yesterday's whole day instead of printing a 0.00 that reads as "we sold nothing".
  const hourNow = Number((await one<{ h: string }>(`select extract(hour from now() at time zone 'Africa/Cairo')::text as h`))?.h ?? 0);
  const earlyDay = hourNow < 6;
  const yest = await one<{ total: string; same_hours: string }>(
    `select coalesce(sum(s.total),0)::text as total,
            coalesce(sum(case when extract(hour from s.created_at at time zone 'Africa/Cairo')
                               <= extract(hour from now() at time zone 'Africa/Cairo') then s.total end),0)::text as same_hours
       from sales s
      where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date - 1
        and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and ($2::uuid is null or s.cashier_id = $2::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)`,
    [branchId, ownId],
  );
  // Returns today, from the same rows the returns screen lists: the band's second count.
  const returnsToday = Number((await one<{ c: number }>(
    `select count(*)::int as c from returns r
      where r.voided_at is null
        and (r.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
        and ($1::uuid is null or r.branch_id = $1::uuid)
        and ($2::uuid is null or r.user_id = $2::uuid)`,
    [branchId, ownId],
  ))?.c ?? 0);
  const updatedClock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" }).format(new Date());

  const yesterday = Number((earlyDay ? yest?.total : yest?.same_hours) ?? 0);
  const yesterdayLabel = earlyDay ? t(safe, "yesterday_full") : t(safe, "vs_yesterday");
  const branchName = branchId
    ? (await one<{ name_ar: string; name_en: string }>(`select name_ar, name_en from branches where id = $1`, [branchId]))
    : null;
  const scopeLabel = branchName ? (safe === "ar" ? branchName.name_ar : branchName.name_en) : t(safe, "all_branches");
  const todayTotal = Number(totals?.total ?? 0);
  const todayCount = Number(totals?.count ?? 0);
  const delta = yesterday > 0 ? Math.round(((todayTotal - yesterday) / yesterday) * 100) : null;
  // A percentage against a tiny baseline is unreadable as growth: 100 EGP yesterday and 5,000
  // today prints as +4900%. Below a baseline of 1,000 the absolute figure is the honest comparison.
  const showPercent = yesterday >= 1000 && delta !== null && Math.abs(delta) < 1000;
  const comparison = showPercent ? `${delta! > 0 ? "+" : ""}${delta}%` : egp(yesterday, safe);
  const compareLabel = `${yesterdayLabel} · ${scopeLabel}`;
  const basket = todayCount > 0 ? todayTotal / todayCount : 0;

  const topItems = await q<{ name: string; qty: number; rev: string }>(
    `select sl.name_snapshot as name, sum(sl.qty)::int as qty, sum(sl.line_total)::text as rev
       from sale_lines sl join sales s on s.id = sl.sale_id
      where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
        and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and ($2::uuid is null or s.cashier_id = $2::uuid)
        and ($3::uuid is null or s.shift_id = $3::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      group by sl.name_snapshot
      order by sum(sl.line_total) desc
      limit 5`,
    [branchId, ownId, ownShift],
  );

  const week = await q<{ day: string; total: string }>(
    `select to_char(d, 'YYYY-MM-DD') as day, coalesce(sum(s.total),0)::text as total
       from generate_series((now() at time zone 'Africa/Cairo')::date - ($3::int - 1), (now() at time zone 'Africa/Cairo')::date, interval '1 day') d
       left join sales s
         on (s.created_at at time zone 'Africa/Cairo')::date = d::date
        and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and ($2::uuid is null or s.cashier_id = $2::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      group by d order by d`,
    [branchId, ownId, days],
  );
  const WEEKDAY_AR = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
  const weekRows = week.map((r) => {
    const d = new Date(`${r.day}T00:00:00Z`);
    return {
      key: r.day,
      value: Number(r.total),
      label: days <= 7
        ? (safe === "ar" ? WEEKDAY_AR[d.getUTCDay()] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()])
        : String(d.getUTCDate()),
      title: `${r.day} · ${egp(r.total, safe)}`,
    };
  });

  const categories = await q<{ name: string | null; total: string }>(
    `select p.category as name, sum(sl.line_total)::text as total
       from sale_lines sl join sales s on s.id = sl.sale_id join products p on p.id = sl.product_id
      where (s.created_at at time zone 'Africa/Cairo')::date >= (now() at time zone 'Africa/Cairo')::date - ($3::int - 1)
        and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and ($2::uuid is null or s.cashier_id = $2::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      group by p.category order by sum(sl.line_total) desc`,
    [branchId, ownId, days],
  );
  const restTotal = categories.slice(5).reduce((n, c) => n + Number(c.total), 0);
  const categoryRows = categories.slice(0, 5).map((c) => ({
    label: c.name || t(safe, "other_category"), value: Number(c.total), text: egp(c.total, safe),
  }));
  if (restTotal > 0) categoryRows.push({ label: t(safe, "other_category"), value: restTotal, text: egp(restTotal, safe) });

  const health = await one<{ good: number; low: number; out: number }>(
    `select count(*) filter (where stock > min_stock)::int as good,
            count(*) filter (where stock > 0 and stock <= min_stock)::int as low,
            count(*) filter (where stock <= 0)::int as out
       from (select p.id, p.min_stock,
                    coalesce(sum(b.qty_on_hand) filter (where (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)
                      and not exists (select 1 from branches tb where tb.id = b.branch_id and tb.is_test)), 0) as stock
               from products p left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
              where p.active group by p.id) x`,
    [branchId],
  );
  const healthTotal = (health?.good ?? 0) + (health?.low ?? 0) + (health?.out ?? 0);

  // What needs a person, counted from the rows themselves rather than described.
  const needs = await one<{ low: number; out: number; expiring: number; open_shifts: number }>(
    `select
       (select count(*)::int from (
          select p.id from products p
            left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
             and not exists (select 1 from branches tb where tb.id = b.branch_id and tb.is_test)
           where p.active and p.min_stock > 0
           group by p.id having coalesce(sum(b.qty_on_hand),0) between 1 and p.min_stock) l) as low,
       (select count(*)::int from (
          select p.id from products p
            left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
             and not exists (select 1 from branches tb where tb.id = b.branch_id and tb.is_test)
           where p.active
           group by p.id having coalesce(sum(b.qty_on_hand),0) <= 0) o) as out,
       (select count(*)::int from batches b join products p on p.id = b.product_id
          join branches br on br.id = b.branch_id and not br.is_test
         where p.active and b.qty_on_hand > 0
           and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 90
           and ($1::uuid is null or b.branch_id = $1::uuid)) as expiring,
       (select count(*)::int from shifts sh
          join branches br on br.id = sh.branch_id and not br.is_test
         where sh.closed_at is null and ($1::uuid is null or sh.branch_id = $1::uuid)) as open_shifts`,
    [branchId],
  );

  // Each money card carries its own week and its own comparison: the same figure at the same hour
  // yesterday, and the last seven days of it. Both from the same payment rows the cards print.
  const methodSeries = await q<{ d: string; cash: string; card: string; other: string }>(
    `select to_char((s.created_at at time zone 'Africa/Cairo')::date, 'YYYY-MM-DD') as d,
            coalesce(sum(sp.amount) filter (where sp.method = 'cash'), 0)::text as cash,
            coalesce(sum(sp.amount) filter (where sp.method = 'card'), 0)::text as card,
            coalesce(sum(sp.amount) filter (where sp.method not in ('cash','card')), 0)::text as other
       from sales s join sale_payments sp on sp.sale_id = s.id
      where (s.created_at at time zone 'Africa/Cairo')::date >= (now() at time zone 'Africa/Cairo')::date - 6
        and (s.created_at at time zone 'Africa/Cairo')::date <= (now() at time zone 'Africa/Cairo')::date
        and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and ($2::uuid is null or s.cashier_id = $2::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      group by 1 order by 1`,
    [branchId, ownId],
  );
  const yestMethods = (await q<{ cash: string; card: string; other: string }>(
    `select coalesce(sum(sp.amount) filter (where sp.method = 'cash'), 0)::text as cash,
            coalesce(sum(sp.amount) filter (where sp.method = 'card'), 0)::text as card,
            coalesce(sum(sp.amount) filter (where sp.method not in ('cash','card')), 0)::text as other
       from sales s join sale_payments sp on sp.sale_id = s.id
      where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date - 1
        and s.status <> 'void'
        and extract(hour from s.created_at at time zone 'Africa/Cairo') <= extract(hour from now() at time zone 'Africa/Cairo')
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and ($2::uuid is null or s.cashier_id = $2::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)`,
    [branchId, ownId],
  ))[0];
  // Seven points per card, oldest first, with a quiet day as a real zero.
  const days7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() + (i - 6) * 86400000);
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  });
  const seriesFor = (key: "cash" | "card" | "other") =>
    days7.map((day) => Number(methodSeries.find((r) => r.d === day)?.[key] ?? 0));
  // A percentage against a tiny baseline is a lie on a card, so below a thousand pounds the
  // difference is named in pounds instead.
  const deltaFor = (now: number, before: number) => {
    const diff = now - before;
    const dir: "up" | "down" | "flat" = Math.abs(diff) < 0.01 ? "flat" : diff > 0 ? "up" : "down";
    // A percentage is only honest when yesterday is a real baseline: below a thousand pounds, or
    // when today is several times yesterday, the difference is named in pounds instead of a
    // four-digit percentage that reads as a bug.
    const asPercent = before >= 1000 && Math.abs(diff) <= before * 2;
    const text = asPercent
      ? `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${Math.round((Math.abs(diff) / before) * 100)}%`
      : `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${egp(Math.abs(diff), safe)}`;
    return { text, dir, label: t(safe, "vs_yesterday_same_hours") };
  };

  // The band's third count, from the same rows the shifts screen lists.
  const openShifts = Number(needs?.open_shifts ?? 0);
  // Arabic counts a drawer the way it counts anything: one, two, a few, then many.
  const openShiftLabel = openShifts === 1 ? t(safe, "open_shifts_one")
    : openShifts === 2 ? t(safe, "open_shifts_two")
    : openShifts <= 10 ? t(safe, "open_shifts_short")
    : t(safe, "open_shifts_one");

  // The rows behind each counter, so the count opens into the things it counts.
  const outRows = await q<{ name_ar: string }>(
    `select p.name_${safe} as name_ar from products p
       left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = b.branch_id and tb.is_test)
      where p.active group by p.id, p.name_${safe} having coalesce(sum(b.qty_on_hand),0) <= 0
      order by p.name_${safe} limit 5`,
    [branchId],
  );
  const shiftRows = await q<{ branch: string; cashier: string | null; opened_at: string }>(
    `select br.name_${safe} as branch, u.name as cashier,
            to_char(sh.opened_at at time zone 'Africa/Cairo','HH24:MI') as opened_at
       from shifts sh join branches br on br.id = sh.branch_id and not br.is_test
       left join users u on u.id = sh.user_id
      where sh.closed_at is null and ($1::uuid is null or sh.branch_id = $1::uuid)
      order by sh.opened_at asc limit 5`,
    [branchId],
  );

  const stockHref = (name: string) => `/${safe}/stock?q=${encodeURIComponent(name)}`;
  const needDetail = {
    low: lowStock.slice(0, 5).map((r: any) => ({
      label: r.name_ar,
      sub: `${t(safe, "min_stock")} ${r.min_stock}`,
      meta: `${r.stock} / ${r.min_stock}`,
      href: stockHref(r.name_ar),
    })),
    out: outRows.map((r) => ({ label: r.name_ar, sub: t(safe, "needs_out_of_stock"), meta: "0", href: stockHref(r.name_ar) })),
    expiring: nearExpiry.slice(0, 5).map((r: any) => ({
      label: r.name_ar,
      sub: r.batch_no,
      meta: `${fmtDate(r.expiry_date)} · ${r.qty_on_hand}`,
      href: stockHref(r.name_ar),
    })),
    open_shifts: shiftRows.map((r) => ({
      label: r.branch,
      sub: r.cashier ?? "—",
      meta: r.opened_at,
      href: `/${safe}/shifts`,
    })),
  };
  const needScreens = {
    low: `/${safe}/stock`,
    out: `/${safe}/stock`,
    expiring: `/${safe}/stock`,
    open_shifts: `/${safe}/shifts`,
  } as const;

  // The week drawn small, so the hero carries the shape of the days behind today's figure.
  const weekMax = Math.max(1, ...weekRows.map((r) => r.value));
  const spark = weekRows
    .map((r, i) => `${i ? "L" : "M"}${((i + 0.5) / weekRows.length) * 100} ${30 - (r.value / weekMax) * 26}`)
    .join(" ");

  // A shortcut is only drawn for a screen the person may open: a tile that redirects is a dead
  // button, and the quick row is the first thing a cashier sees.
  const quick = ([
    ["pos", "nav_pos"],
    ["stock", "nav_stock"],
    ["availability", "nav_availability"],
    ["shifts", "nav_shifts"],
  ] as const).filter(([id]) => can(user, viewPerm(id)));

  return (
    <>
      <ScrollReveal />
      {/* The hero carries the day's own figures, so the first screen answers "how is today going"
          before a single card is read. The numbers are the same rows the cards below use. */}
      <section className="hero-dash mb-4" data-hero="dashboard">
        <span aria-hidden className="hero-dash-light" />
        <span aria-hidden className="hero-dash-arc" />
        <div className="hero-dash-inner">
          <div className="hero-dash-lead">
            {/* Who and when, so the figure under it has a frame rather than a page title above it. */}
            <div className="hero-dash-idrow">
              <div className="min-w-0">
                <span className="hero-dash-eyebrow">
                  {`${scopeLabel} · ${new Intl.DateTimeFormat(safe === "ar" ? "ar-EG-u-nu-latn" : "en-GB",
                    { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Cairo" }).format(new Date())}`}
                </span>
                <h1 className="hero-dash-title">{t(safe, "today_title")}</h1>
              </div>
              <div className="hero-dash-meta">
                <span className="hero-dash-stamp">{t(safe, "updated_at")} <span dir="ltr" className="tabular-nums">{updatedClock}</span></span>
                <RefreshButton label={t(safe, "refresh_now")} />
              </div>
            </div>

            {/* The day's takings: the one loud figure on the screen. */}
            <div className="hero-dash-figure">
              {/* For a counter role the figure is his own drawer, so the label says so rather than
                  calling his shift "today". */}
              <div className="hero-dash-fig-label">{ownShift ? t(safe, "shift_sales_own") : t(safe, "today_sales")}</div>
              <div className="hero-dash-big"><span dir="ltr">{egp(todayTotal, safe)}</span></div>
              {ownShift ? (
                <div className="hero-dash-delta">
                  <span>{t(safe, "your_day_sales")}</span>
                  <b dir="ltr">{egp(ownDay ?? 0, safe)}</b>
                  <span aria-hidden className="hero-dash-sep" />
                  <span>{t(safe, "your_shifts_today")}</span>
                </div>
              ) : null}
              <div className="hero-dash-delta">
                <span>{compareLabel}</span>
                <b dir="ltr">{comparison}</b>
                <span aria-hidden className="hero-dash-sep" />
                <span>{t(safe, "invoices_plural")}</span>
                <b dir="ltr">{todayCount}</b>
              </div>
            </div>

            {/* Three live counts, each one a door to the screen that owns it. */}
            <div className="hero-dash-chips">
              {can(user, viewPerm("sales")) ? (
                <Link href={`/${safe}/sales`} className="hero-chip">
                  <span className="hero-chip-count" dir="ltr">{todayCount}</span>
                  <span className="hero-chip-label">{t(safe, "invoices_plural")}</span>
                </Link>
              ) : null}
              {can(user, viewPerm("returns")) ? (
                <Link href={`/${safe}/returns`} className="hero-chip">
                  <span className="hero-chip-count" dir="ltr">{returnsToday}</span>
                  <span className="hero-chip-label">{t(safe, "returns_today")}</span>
                </Link>
              ) : null}
              {can(user, viewPerm("shifts")) ? (
                <Link href={`/${safe}/shifts`} className="hero-chip">
                  <span className="hero-chip-count" dir="ltr">{openShifts}</span>
                  <span className="hero-chip-label">{openShiftLabel}</span>
                </Link>
              ) : null}
            </div>
          </div>

          <div className="hero-dash-side">
            {/* The shape of the last seven days, so the day's figure is read against the week
                rather than against nothing. Real rows only; a flat line is a real flat week. */}
            <div>
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <span className="hero-dash-week-label">{t(safe, "last_7_days")}</span>
                <span className="hero-dash-week-max" dir="ltr">{egp(Math.max(...weekRows.map((r) => r.value)), safe)}</span>
              </div>
              <div className="relative" dir="ltr">
                <svg viewBox="0 0 100 34" preserveAspectRatio="none" className="h-14 w-full" aria-hidden data-hero-spark>
                  <defs>
                    <linearGradient id="hero-week-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgb(255 255 255)" stopOpacity=".30" />
                      <stop offset="100%" stopColor="rgb(255 255 255)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <line x1="0" y1="31" x2="100" y2="31" stroke="rgb(255 255 255 / .22)" strokeWidth=".6" vectorEffect="non-scaling-stroke" />
                  <path d={`${spark} L${((weekRows.length - 0.5) / weekRows.length) * 100} 31 L${(0.5 / weekRows.length) * 100} 31 Z`} fill="url(#hero-week-fill)" />
                  <path d={spark} fill="none" stroke="rgb(255 255 255 / .85)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" className="trend-line" />
                  <circle cx={((weekRows.length - 0.5) / weekRows.length) * 100} cy={30 - (weekRows[weekRows.length - 1].value / weekMax) * 26} r="1.6"
                          fill="#fff" stroke="rgb(12 35 78 / .5)" strokeWidth=".6" vectorEffect="non-scaling-stroke" />
                </svg>
                <div className="mt-0.5 flex justify-between text-[10px] text-white/75">
                  {weekRows.map((r) => <span key={r.key}>{r.label}</span>)}
                </div>
              </div>
            </div>
            <Link href={`/${safe}/sales`} className="hero-dash-action w-fit">
              {t(safe, "nav_sales")}
              <svg viewBox="0 0 24 24" className="h-4 w-4 ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 6l-6 6 6 6" /></svg>
            </Link>
          </div>
        </div>
      </section>
      {/* The row is as wide as the doors the person actually has: two shortcuts fill the line
          instead of leaving half of it empty. */}
      {/* The money row is a different animal from the shortcut row above it: the figure leads,
          the label is its caption, and each card carries its own share of the day as a hairline
          bar, so the four read as one instrument rather than four more buttons. */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <MoneyStat index={0} locale={safe} label={t(safe, "today_cash")} amount={totals?.cash ?? 0} tone="accent"
          delta={deltaFor(Number(totals?.cash ?? 0), Number(yestMethods?.cash ?? 0))} series={seriesFor("cash")}
          share={todayTotal > 0 ? Math.round((Number(totals?.cash ?? 0) / todayTotal) * 100) : 0} shareLabel={t(safe, "cash_share")} />
        <MoneyStat index={1} locale={safe} label={t(safe, "today_card")} amount={totals?.card ?? 0} tone="teal"
          delta={deltaFor(Number(totals?.card ?? 0), Number(yestMethods?.card ?? 0))} series={seriesFor("card")}
          share={todayTotal > 0 ? Math.round((Number(totals?.card ?? 0) / todayTotal) * 100) : 0} shareLabel={t(safe, "card_share")} />
        <MoneyStat index={2} locale={safe} label={t(safe, "other_methods")} amount={other} tone="violet"
          delta={deltaFor(other, Number(yestMethods?.other ?? 0))} series={seriesFor("other")}
          share={todayTotal > 0 ? Math.round((other / todayTotal) * 100) : 0} shareLabel={notCashOrCard(safe, totals)} />
        <MoneyStat index={3} locale={safe} label={t(safe, "avg_basket")} amount={basket} tone="green"
          shareLabel={`${t(safe, "today_count")} · ${todayCount}`} />
      </div>

      {/* Quick actions: named, then a band that takes the page's width and carries each live
          count as a door that moves past the eye. Still for reduced motion, still on hover. */}
      <section data-reveal className="mt-4">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="h2">{t(safe, "quick_actions")}</h2>
          <span className="text-xs text-muted">{t(safe, "needs_me_now_hint")}</span>
        </div>
        <NeedsTicker
          locale={safe}
          calm={t(safe, "needs_calm")}
          items={[
            ...(seesStock ? [{ key: "low" as const, label: t(safe, "needs_low_stock"), count: Number(needs?.low ?? 0), href: `/${safe}/stock`, tone: "warn" as const }] : []),
            ...(seesStock ? [{ key: "out" as const, label: t(safe, "needs_out_of_stock"), count: Number(needs?.out ?? 0), href: `/${safe}/stock`, tone: "danger" as const }] : []),
            ...(seesExpiry ? [{ key: "expiring" as const, label: t(safe, "needs_near_expiry"), count: Number(needs?.expiring ?? 0), href: `/${safe}/stock/expiry`, tone: "warn" as const }] : []),
            { key: "open_shifts" as const, label: t(safe, "needs_open_shifts"), count: Number(needs?.open_shifts ?? 0), href: `/${safe}/shifts`, tone: "accent" as const },
          ].filter((i) => i.count > 0)}
        />
      </section>
      {/* One row on a laptop, in his order: the week, the category split, the hours, the shelf. */}
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">
        <section data-reveal data-reveal-delay="180" className="card card-pad flex flex-col tone-sales">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="h2">{safe === "ar" ? `آخر ${days} ${days <= 10 ? "أيام" : "يوم"}` : `Last ${days} days`}</h2>
            <span className="text-xs text-muted">
              {t(safe, "week_total")} · <span className="tabular-nums">{egp(weekRows.reduce((n, r) => n + r.value, 0), safe)}</span>
            </span>
          </div>
          {/* A range that re-queries: three links, no script, and the URL carries the answer. */}
          <div className="mb-2 inline-flex rounded-full border border-line p-0.5" role="group"
               aria-label={safe === "ar" ? "مدة الرسم" : "Chart window"}>
            {[7, 14, 30].map((d) => (
              <Link key={d} href={`/${safe}/today?days=${d}`} scroll={false}
                    aria-current={days === d ? "true" : undefined}
                    data-testid={`range-${d}`}
                    className={`grid min-h-[36px] min-w-[52px] place-items-center rounded-full px-3 text-[11px] font-semibold tabular-nums transition-colors ${
                      days === d ? "bg-accent text-white shadow-sm" : "text-muted hover:text-ink"}`}>
                {d}
              </Link>
            ))}
          </div>
          <p className="chart-cap mb-3">{t(safe, "cap_daily")}</p>
          <div className="flex min-h-0 flex-1 flex-col"><TrendChart rows={weekRows.map((r) => ({ ...r, amountText: egp(r.value, safe) }))} /></div>
        </section>        <section data-reveal data-reveal-delay="240" className="card card-pad flex flex-col tone-stock">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <h2 className="h2">{t(safe, "category_share")}</h2>
            <span className="text-xs text-muted">{safe === "ar" ? `آخر ${days} ${days <= 10 ? "أيام" : "يوم"}` : `Last ${days} days`}</span>
          </div>
          <p className="chart-cap mb-3">{t(safe, "cap_category")}</p>
          {categoryRows.length ? (
            <div className="flex min-h-0 flex-1 items-center"><Donut totalLabel={t(safe, "week_total")} totalText={egp(categoryRows.reduce((n, r) => n + r.value, 0), safe)} rows={categoryRows} /></div>
          ) : <Empty text={t(safe, "empty_checked")} />}
        </section>        <section data-reveal data-reveal-delay="120" className="card card-pad flex flex-col tone-sales">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <h2 className="h2">{t(safe, "sales_by_hour")}</h2>
            {/* The bars and the day's sales are two views of one sum; they are printed side by
                side so a reader can see that they agree instead of trusting that they do. */}
            <span className="text-xs text-muted">
              {t(safe, "hours_sum")} · <span className="tabular-nums">{egp(hours.reduce((n, h) => n + h.value, 0), safe)}</span>
            </span>
          </div>
          <p className="chart-cap mb-3">{t(safe, "cap_hours")}</p>
          {hourly.length ? (
            <div className="flex min-h-0 flex-1 items-center"><HourColumns
              rows={hours}
              peakLabel={t(safe, "peak_hour")}
              invoicesLabel={t(safe, "invoices_plural")}
              emptyLabel={t(safe, "hours_empty")}
              peakText={`${hours.reduce((a, b) => (b.value > a.value ? b : a), hours[0]).hour}:00 · ${egp(hours.reduce((a, b) => (b.value > a.value ? b : a), hours[0]).value, safe)}`}
            /></div>
          ) : <Empty text={t(safe, "empty_checked")} />}
        </section>        {seesStock && <section data-reveal data-reveal-delay="300" className="card card-pad flex flex-col tone-stock">
          <h2 className="h2 mb-1">{t(safe, "stock_health")}</h2>
          <p className="chart-cap mb-3">{t(safe, "cap_stock")}</p>
          <div className="flex min-h-0 flex-1 items-center"><Donut
            totalLabel={t(safe, "nav_products")}
            totalText={String(healthTotal)}
            rows={[
              { label: t(safe, "health_good"), value: health?.good ?? 0, text: String(health?.good ?? 0), color: 1 },
              { label: t(safe, "health_low"), value: health?.low ?? 0, text: String(health?.low ?? 0), color: 2 },
              { label: t(safe, "health_out"), value: health?.out ?? 0, text: String(health?.out ?? 0), color: 3 },
            ]}
          /></div>
        </section>}
      </div>

      {/* The best items of the day are a section across the page, not a quarter of a row: one
          tile per item, ranked, with the share it took and what it took. */}
      <section data-reveal data-reveal-delay="200" className="card card-pad mt-4 tone-stock">
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <h2 className="h2">{t(safe, "top_items")}</h2>
          <span className="text-xs text-muted">{t(safe, "cap_items")}</span>
        </div>
        {topItems.length ? (
          <ol className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {topItems.map((r, i) => {
              const share = todayTotal > 0 ? Math.round((Number(r.rev) / todayTotal) * 100) : 0;
              const widest = Math.max(1, ...topItems.map((x) => Number(x.rev)));
              return (
                <li key={`${r.name}-${i}`} className="rounded-2xl border border-line/60 bg-surface-2/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-accent/15 text-[11px] font-bold text-accent tabular-nums">{i + 1}</span>
                    <span className="text-xs font-semibold text-muted tabular-nums">{share}%</span>
                  </div>
                  <p className="mt-2 min-h-[3.4rem] text-[13px] font-semibold leading-snug">{r.name}</p>
                  <div className="bar-track mt-2"><span className="bar-fill" style={{ width: `${(Number(r.rev) / widest) * 100}%`, animationDelay: `${i * 0.05}s` }} /></div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2 text-[11px] text-muted">
                    <span className="tabular-nums">{r.qty} ×</span>
                    <span className="tabular-nums">{egp(r.rev, safe)}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : <Empty text={t(safe, "empty_checked")} />}
      </section>

      {/* The ledger is the width of the page: it is the thing the screen is read for. */}
      <div className="mt-4">
        <section data-reveal data-reveal-delay="360" className="card overflow-hidden">
          {/* The strip belongs to the list under it: the block is named once, and the way to the
              whole ledger is where the list ends rather than buried under it. */}
          <div className="activity-head">
            <h2 className="h2">{t(safe, "latest_operations")}</h2>
            <Link href={`/${safe}/sales`} className="activity-head-link">
              {t(safe, "see_all")}
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M15 6l-6 6 6 6" /></svg>
            </Link>
          </div>
          <div className="p-3 sm:p-4">
            {recentRows.length ? (
              <InvoiceList locale={safe} rows={recentRows} initial={12} />
            ) : <Empty text={t(safe, "empty_checked")} />}
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          {seesExpiry && <section data-reveal data-reveal-delay="420" className="card card-pad tone-stock">
            <h2 className="h2 mb-2">{t(safe, "near_expiry_list")}</h2>
            {nearExpiry.length ? (
              <ShowMore locale={safe} initial={4} listClassName="space-y-1.5 text-sm">
                {nearExpiry.map((r: any, i: number) => (
                  /* On a phone the date and the quantity get their own line: squeezed onto one
                     line with the name they wrap and the row reads as broken. */
                  <li key={i}>
                  {/* The row opens the shelf on that item: a list of names that does nothing when
                      it is tapped is a dead end, and this is the screen where the pharmacist acts. */}
                  <Link href={`/${safe}/stock?q=${encodeURIComponent(r.name_ar)}`}
                        className="press-soft flex min-h-[44px] flex-col justify-center gap-0.5 py-1.5 transition-colors hover:text-accent sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <span className="min-w-0 truncate">{r.name_ar} <span className="text-xs text-muted">· {r.batch_no}</span></span>
                    <span className={`shrink-0 whitespace-nowrap text-xs tabular-nums ${Number(r.days_left) < 30 ? "text-danger" : "text-warn"}`}>
                      <span dir="ltr" className="tabular-nums">{fmtDate(r.expiry_date)} · {r.qty_on_hand}</span>
                    </span>
                  </Link>
                  </li>
                ))}
              </ShowMore>
            ) : <Empty text={t(safe, "empty_checked")} />}
          </section>}

          {seesStock && <section data-reveal data-reveal-delay="480" className="card card-pad tone-stock">
            <h2 className="h2 mb-2">{t(safe, "low_stock_list")}</h2>
            {lowStock.length ? (
              <ShowMore locale={safe} initial={4} listClassName="space-y-1.5 text-sm">
                {lowStock.map((r: any, i: number) => (
                  <li key={i}>
                    <Link href={`/${safe}/stock?q=${encodeURIComponent(r.name_ar)}`}
                          className="press-soft flex min-h-[44px] items-center justify-between gap-3 py-1.5 transition-colors hover:text-accent">
                      <span className="min-w-0 truncate">{r.name_ar}</span>
                      <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-danger" dir="ltr">{r.stock} / {r.min_stock}</span>
                    </Link>
                  </li>
                ))}
              </ShowMore>
            ) : <Empty text={t(safe, "empty_checked")} />}
          </section>}
      </div>
      <p className="mt-4 text-center text-[11px] text-muted">{t(safe, "demo_notice")}</p>
    </>
  );
}