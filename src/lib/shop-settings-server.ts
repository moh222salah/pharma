import { cache } from "react";
import { q } from "./db";
import { landingFrom, receiptSettings, shopIdentity, type ShopSettings } from "./shop-settings";
import { themeFrom, type Theme } from "./theme";

/** The server side of the shop's switches. Kept apart from the pure helpers because a client
    component imports those, and the database client must never follow them into the browser. */
export const shopSettings = cache(async (): Promise<ShopSettings> => {
  const rows = await q<{ key: string; value: unknown }>(
    `select key, value from settings where key in ('receipt','cashier_landing','shop','theme')`,
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { receipt: receiptSettings(map.receipt), cashierLanding: landingFrom(map.cashier_landing), shop: shopIdentity(map.shop), theme: themeFrom(map.theme) };
});
