"use client";

/* Browser storage is per origin, not per organization. Without this, a till used by two
   organizations would show one the other's held sales and push its unsent operations into the
   wrong shop. The shop that existed before organizations keeps the old names, so nothing it has
   not sent yet is left behind. */

export const LEGACY_ORG_ID = "11111111-1111-4111-8111-111111111111";
const ORG_KEY = "pharma-org";

function currentOrg(): string {
  if (typeof document === "undefined") return LEGACY_ORG_ID;
  const fromCookie = /(?:^|;\s*)pharma_org=([0-9a-f-]{36})/i.exec(document.cookie)?.[1];
  try {
    if (fromCookie) window.localStorage.setItem(ORG_KEY, fromCookie);
    // The cookie dies with the session; a till working offline past it stays in its own shop.
    return fromCookie ?? window.localStorage.getItem(ORG_KEY) ?? LEGACY_ORG_ID;
  } catch {
    return fromCookie ?? LEGACY_ORG_ID;
  }
}

export function orgKey(name: string): string {
  const org = currentOrg();
  return org === LEGACY_ORG_ID ? name : `${name}@${org}`;
}
