import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireUser, str } from "@/lib/api";
import { landingFrom, printablePhone, receiptSettings } from "@/lib/shop-settings";
import { shopSettings } from "@/lib/shop-settings-server";

export const dynamic = "force-dynamic";

/** The shop's own switches. Two of them are questions only the owner can answer, so the app
    carries both readings and he picks: what a receipt prints, and where a cashier lands. */
export async function GET() {
  try {
    const user = await requireUser();
    assertCan(user, "settings.manage");
    const rows = await q<{ key: string; value: unknown }>(
      `select key, value from settings where key in ('receipt','cashier_landing')`,
    );
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const branches = await q<{ id: string; code: string; name_ar: string; name_en: string; address: string | null; phone: string | null }>(
      `select id, code, name_ar, name_en, address, phone from branches where active and not is_test order by code`,
    );
    return ok({
      receipt: receiptSettings(map.receipt),
      cashier_landing: landingFrom(map.cashier_landing),
      can_edit_branches: user.role === "owner",
      branches: branches.map((b) => ({
        ...b,
        phone_prints: printablePhone(b.phone) !== null,
      })),
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "settings.manage");
    const body = await readJson(req);
    const action = str(body.action, 20);

    if (action === "receipt") {
      const incoming = body.receipt ?? {};
      const receipt = receiptSettings({
        header_ar: str(incoming.header_ar, 60) ?? "",
        header_en: str(incoming.header_en, 60) ?? "",
        footer_ar: str(incoming.footer_ar, 120) ?? "",
        footer_en: str(incoming.footer_en, 120) ?? "",
        show_address: incoming.show_address === true,
        show_phone: incoming.show_phone === true,
      });
      const before = await q<{ value: unknown }>(`select value from settings where key = 'receipt'`);
      const previous = receiptSettings(before[0]?.value);
      await q(
        `insert into settings (key, value) values ('receipt', $1::jsonb)
         on conflict (key) do update set value = excluded.value, updated_at = now()`,
        [JSON.stringify(receipt)],
      );
      // The audit names what changed, because "receipt settings" alone tells a reader nothing
      // about why yesterday's receipts had no phone number on them.
      const changed: string[] = [];
      if (previous.show_address !== receipt.show_address) changed.push(`address ${receipt.show_address ? "on" : "off"}`);
      if (previous.show_phone !== receipt.show_phone) changed.push(`phone ${receipt.show_phone ? "on" : "off"}`);
      if (previous.header_ar !== receipt.header_ar || previous.header_en !== receipt.header_en) changed.push("header");
      if (previous.footer_ar !== receipt.footer_ar || previous.footer_en !== receipt.footer_en) changed.push("footer");
      await audit({
        user, action: "settings.receipt", entity: "settings", entityId: "receipt",
        summary: changed.length ? changed.join(" · ") : "no change", ip: clientIp(req),
      });
      return ok({ ok: true, receipt });
    }

    if (action === "landing") {
      const mode = landingFrom(str(body.mode, 10));
      await q(
        `insert into settings (key, value) values ('cashier_landing', to_jsonb($1::text))
         on conflict (key) do update set value = excluded.value, updated_at = now()`,
        [mode],
      );
      await audit({ user, action: "settings.cashier_landing", entity: "settings", entityId: "cashier_landing", summary: mode, ip: clientIp(req) });
      return ok({ ok: true, cashier_landing: mode });
    }

    return fail(400, "unknown_action");
  } catch (err) {
    return handleError(err);
  }
}
