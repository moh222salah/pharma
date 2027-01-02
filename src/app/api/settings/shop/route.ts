import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { landingFrom, printablePhone, receiptSettings, shopIdentity } from "@/lib/shop-settings";
import { themeFrom } from "@/lib/theme";
import { shopSettings } from "@/lib/shop-settings-server";
import { PROFILE_DEFAULT, profileFrom } from "@/lib/shop-profile";

export const dynamic = "force-dynamic";

/** The shop's own switches. Two of them are questions only the owner can answer, so the app
    carries both readings and he picks: what a receipt prints, and where a cashier lands. */
export async function GET() {
  try {
    const user = await requireUser();
    assertCan(user, "settings.manage");
    const rows = await q<{ key: string; value: unknown }>(
      `select key, value from settings where key in ('receipt','cashier_landing','shop_profile')`,
    );
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const branches = await q<{ id: string; code: string; name_ar: string; name_en: string; address: string | null; phone: string | null }>(
      `select id, code, name_ar, name_en, address, phone from branches where active and not is_test order by sort_index, code`,
    );
    return ok({
      profile: profileFrom(map.shop_profile ?? PROFILE_DEFAULT),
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
    const user = await requireEditor();
    assertCan(user, "settings.manage");
    const body = await readJson(req);
    const action = str(body.action, 20);

    if (action === "profile") {
      // The shop's own description of itself. Every field is the owner's; an empty one is stored
      // empty and reads as «غير متاح بعد» on the screen, never as a value we made up.
      const profile = profileFrom(body.profile ?? {});
      // The zone is asked of the database too: the reports cut their day with it, and a name the
      // server cannot read would leave every report empty instead of failing where it was typed.
      const zoneOk = await q<{ ok: boolean }>(`select pharma_tz_valid($1) as ok`, [profile.basics.timezone]);
      if (!zoneOk[0]?.ok) {
        return fail(400, "bad_timezone");
      }
      await q(
        `insert into settings (key, value) values ('shop_profile', $1::jsonb)
         on conflict (org_id, key) do update set value = excluded.value, updated_at = now()`,
        [JSON.stringify(profile)],
      );
      await audit({ user, action: "settings.profile", entity: "settings", entityId: "shop_profile", ip: clientIp(req) });
      return ok({ profile });
    }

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
         on conflict (org_id, key) do update set value = excluded.value, updated_at = now()`,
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
         on conflict (org_id, key) do update set value = excluded.value, updated_at = now()`,
        [mode],
      );
      await audit({ user, action: "settings.cashier_landing", entity: "settings", entityId: "cashier_landing", summary: mode, ip: clientIp(req) });
      return ok({ ok: true, cashier_landing: mode });
    }

    if (action === "identity") {
      const incoming = body.shop ?? {};
      const next = shopIdentity({
        name_ar: str(incoming.name_ar, 80) ?? "",
        name_en: str(incoming.name_en, 80) ?? "",
        whatsapp: str(incoming.whatsapp, 40) ?? "",
        currency: str(incoming.currency, 3) ?? "EGP",
      });
      const before = await q<{ value: unknown }>(`select value from settings where key = 'shop'`);
      const previous = shopIdentity(before[0]?.value);
      await q(
        `insert into settings (key, value) values ('shop', $1::jsonb)
         on conflict (org_id, key) do update set value = excluded.value, updated_at = now()`,
        [JSON.stringify(next)],
      );
      const changed: string[] = [];
      if (previous.name_ar !== next.name_ar || previous.name_en !== next.name_en) changed.push("name");
      if (previous.whatsapp !== next.whatsapp) changed.push("whatsapp");
      if (previous.currency !== next.currency) changed.push("currency");
      await audit({
        user, action: "settings.identity", entity: "settings", entityId: "shop",
        summary: changed.length ? changed.join(" · ") : "no change", ip: clientIp(req),
      });
      return ok({ ok: true, shop: next });
    }

    if (action === "theme") {
      const incoming = body.theme ?? {};
      const next = themeFrom({ accent: str(incoming.accent, 7) ?? "" });
      const before = await q<{ value: unknown }>(`select value from settings where key = 'theme'`);
      const previous = themeFrom(before[0]?.value);
      await q(
        `insert into settings (key, value) values ('theme', $1::jsonb)
         on conflict (org_id, key) do update set value = excluded.value, updated_at = now()`,
        [JSON.stringify(next)],
      );
      await audit({
        user, action: "settings.theme", entity: "settings", entityId: "theme",
        summary: previous.accent === next.accent ? "no change" : `${previous.accent} → ${next.accent}`, ip: clientIp(req),
      });
      return ok({ ok: true, theme: next });
    }

    return fail(400, "unknown_action");
  } catch (err) {
    return handleError(err);
  }
}
