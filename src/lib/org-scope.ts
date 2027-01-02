const LEGACY_ORG = "00000000-0000-4000-8000-000000000001";

/** Suffix for anything a browser keeps for one organisation. The first organisation keeps the
    original names, so nothing already saved on a till is left behind. */
export function orgScope(): string {
  if (typeof document === "undefined") return "";
  const org = /(?:^|; )pharma_org=([0-9a-f-]{36})/.exec(document.cookie)?.[1];
  return !org || org === LEGACY_ORG ? "" : `-${org}`;
}
