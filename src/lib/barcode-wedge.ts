/** Shared keyboard-wedge barcode input helpers. Scanner output is text, not numeric data. */
export type WedgeKey = { key: string; code: string };
export type WedgeBurst = { length: number; startedAt: number; endedAt: number; maxGap: number };

export function wedgeCharacter(event: WedgeKey): string | null {
  if (event.key.length === 1 && event.key >= " " && event.key <= "~") return event.key;
  const code = event.code ?? "";
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return code.slice(6);
  return null;
}

export function isWedgeBurst(burst: WedgeBurst): boolean {
  return burst.length >= 6 && burst.length <= 80
    && burst.endedAt - burst.startedAt <= 1400
    && burst.maxGap <= 85;
}
