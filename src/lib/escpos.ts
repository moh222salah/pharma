/**
 * ESC/POS receipt building.
 *
 * Arabic does not print from the printer's built-in code pages on most cheap
 * thermal printers, so the receipt is rasterised in the browser (where the text
 * is shaped correctly) and sent as a bitmap: ESC/POS `GS v 0`.
 */

export const ESC = 0x1b;
export const GS = 0x1d;

export type Bitmap = { widthDots: number; heightDots: number; pixels: Uint8Array };

/** Pack 1-bit rows: pixels are 0 (white) / 1 (black), row-major, MSB first. */
export function packBitmap(bitmap: Bitmap): Uint8Array {
  const bytesPerRow = Math.ceil(bitmap.widthDots / 8);
  const out = new Uint8Array(bytesPerRow * bitmap.heightDots);
  for (let y = 0; y < bitmap.heightDots; y += 1) {
    for (let x = 0; x < bitmap.widthDots; x += 1) {
      if (bitmap.pixels[y * bitmap.widthDots + x]) {
        out[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return out;
}

function ascii(text: string): Uint8Array {
  const out: number[] = [];
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    out.push(code < 128 ? code : 0x3f); // non-ASCII becomes '?'
  }
  return Uint8Array.from(out);
}

export function buildRasterJob(bitmap: Bitmap, opts: { cut?: boolean; feed?: number } = {}): Uint8Array {
  const packed = packBitmap(bitmap);
  const bytesPerRow = Math.ceil(bitmap.widthDots / 8);
  const chunks: Uint8Array[] = [];
  const push = (arr: ArrayLike<number>) => chunks.push(Uint8Array.from(arr));

  push([ESC, 0x40]);                 // initialise
  push([ESC, 0x61, 0x01]);           // centre
  push([ESC, 0x33, 0x18]);           // line spacing 24 dots
  // GS v 0 m xL xH yL yH
  push([GS, 0x76, 0x30, 0x00, bytesPerRow & 0xff, (bytesPerRow >> 8) & 0xff,
        bitmap.heightDots & 0xff, (bitmap.heightDots >> 8) & 0xff]);
  chunks.push(packed);
  push([ESC, 0x32]);                 // default spacing
  push(ascii("\n".repeat(opts.feed ?? 3)));
  if (opts.cut !== false) push([GS, 0x56, 0x42, 0x00]); // partial cut with feed

  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return typeof btoa === "function" ? btoa(binary) : Buffer.from(bytes).toString("base64");
}

export function fromBase64(value: string): Uint8Array {
  if (typeof atob === "function") {
    const binary = atob(value);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(value, "base64"));
}

/** Structural check used by the tests: header, raster command, cut. */
export function describeJob(bytes: Uint8Array) {
  return {
    init: bytes[0] === ESC && bytes[1] === 0x40,
    raster: bytes.includes(GS) && hasSequence(bytes, [GS, 0x76, 0x30, 0x00]),
    cut: hasSequence(bytes, [GS, 0x56, 0x42, 0x00]),
    size: bytes.length,
  };
}

function hasSequence(haystack: Uint8Array, needle: number[]): boolean {
  outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}
