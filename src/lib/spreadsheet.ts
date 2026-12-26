import readWorkbook from "read-excel-file/node";

export type Sheets = Map<string, unknown[][]>;
export type Row = Record<string, unknown>;

/** xlsx is a zip, so it starts with PK; anything else is read as delimited text (UTF-8). */
export async function readSheets(buf: Buffer): Promise<Sheets> {
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    return new Map((await readWorkbook(buf)).map((s) => [s.sheet, s.data as unknown[][]]));
  }
  // The old binary .xls and other non-text files carry zero bytes; reading them as text would
  // produce rows of rubbish instead of an error.
  if (buf.includes(0)) throw new Error("unreadable_workbook");
  return new Map([["csv", parseDelimited(buf.toString("utf8").replace(/^\uFEFF/, ""))]]);
}

function parseDelimited(text: string): unknown[][] {
  const first = text.slice(0, text.search(/\r?\n|$/));
  const delimiter = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Row 1 holds the column names. Rows with nothing in them are skipped. */
export function toRows(cells: unknown[][] | undefined, blank: unknown = null): Row[] {
  const [head, ...rows] = cells ?? [];
  if (!head) return [];
  const names = head.map((h) => String(h ?? "").trim());
  return rows
    .filter((r) => r.some((c) => c !== null && c !== undefined && c !== ""))
    .map((r) => Object.fromEntries(names.map((h, i) => [h, r[i] ?? blank]).filter(([h]) => h !== "")));
}
