import { q } from "./db";
import { landingFrom, receiptSettings, shopIdentity, type ShopSettings } from "./shop-settings";
import { themeFrom, type Theme } from "./theme";
import { PROFILE_DEFAULT, profileFrom } from "./shop-profile";
import { setCurrency } from "./money";
import { setDatePrefs } from "./dates";

/** The server side of the shop's switches. Kept apart from the pure helpers because a client
    component imports those, and the database client must never follow them into the browser.

    The shop's own description (name, logo, currency, receipt text, basics) is stored once, under
    `shop_profile`. The older `shop` row is still read so nothing he filled before is lost: the
    profile wins where it has a value, the older row fills what it does not. */
export async function shopSettings(): Promise<ShopSettings> {
  let rows = await q<{ key: string; value: unknown }>(
    `select key, value from settings where key in ('receipt','cashier_landing','shop','theme','shop_profile')`,
  );
  if (!rows.length) rows = await q<{ key: string; value: unknown }>(`select key, value from app_public_settings()`);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const profile = map.shop_profile === undefined ? PROFILE_DEFAULT : profileFrom(map.shop_profile);
  const older = shopIdentity(map.shop);
  const shop = {
    name_ar: profile.identity.name_ar || older.name_ar,
    name_en: profile.identity.name_en || older.name_en,
    whatsapp: profile.identity.whatsapp || older.whatsapp,
    currency: profile.currency.code || older.currency,
  };
  // Every figure in the product reads this formatter, so it is told the shop's money once, here.
  setCurrency(profile.currency);
  // And every date reads this clock, told the shop's timezone and the order it writes a date in.
  setDatePrefs({ timezone: profile.basics.timezone, format: profile.basics.date_format });
  return {
    receipt: receiptSettings(map.receipt),
    cashierLanding: landingFrom(map.cashier_landing),
    shop,
    theme: themeFrom(map.theme) as Theme,
    profile,
  };
}
