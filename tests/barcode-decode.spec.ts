import { test, expect } from "@playwright/test";
import { decodeRgba } from "../src/lib/scan-decode";

/**
 * The decode pipeline, proved without a phone.
 *
 * A real EAN-13 is drawn from its own bit pattern into a pixel buffer - bars, quiet zones, the same
 * geometry a pack has - and the exact function the scanner calls is asked to read it back. If this
 * passes, the reader works; a camera that fails afterwards is a camera problem, not a decoder one.
 */

// EAN-13 left/right encodings, six modules each.
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
// Which of L/G each of the six left digits uses, chosen by the leading digit.
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** EAN-13 check digit: weights 1,3,1,3... over the first twelve digits. */
export function ean13CheckDigit(twelve: string) {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(twelve[i]) * (i % 2 === 0 ? 1 : 3);
  return String((10 - (sum % 10)) % 10);
}

/** The full module string of an EAN-13: start guard, six left digits, centre, six right, end guard. */
export function ean13Modules(code13: string) {
  const lead = Number(code13[0]);
  const parity = PARITY[lead];
  let bits = "101";
  for (let i = 0; i < 6; i++) {
    const d = Number(code13[i + 1]);
    bits += parity[i] === "L" ? L[d] : G[d];
  }
  bits += "01010";
  for (let i = 0; i < 6; i++) bits += R[Number(code13[i + 7])];
  bits += "101";
  return bits;
}

/** Draws those modules as black-on-white pixels, with the quiet zone a printed pack has. */
export function ean13Pixels(code13: string, moduleWidth = 3, height = 120, quiet = 12) {
  const bits = ean13Modules(code13);
  const width = (bits.length + quiet * 2) * moduleWidth;
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let m = 0; m < bits.length; m++) {
    if (bits[m] !== "1") continue;
    const x0 = (quiet + m) * moduleWidth;
    for (let x = x0; x < x0 + moduleWidth; x++) {
      for (let y = 0; y < height; y++) {
        const p = (y * width + x) * 4;
        rgba[p] = rgba[p + 1] = rgba[p + 2] = 0;
      }
    }
  }
  return { rgba, width, height };
}

test("the decoder reads a real EAN-13 back from pixels", async () => {
  // His pack's digits. The check digit on 684512225445 is 0, so the valid code is 6845122254450;
  // the 8 in the screenshot would be refused by any EAN-13 reader, which is worth knowing.
  const twelve = "684512225445";
  const code = twelve + ean13CheckDigit(twelve);
  const { rgba, width, height } = ean13Pixels(code);
  const read = decodeRgba(rgba, width, height);
  console.log(`rendered ${code} at ${width}x${height}px, decoder returned: ${read?.text ?? "nothing"} (${read?.format ?? "-"})`);
  expect(read?.text).toBe(code);
});

test("the decoder reads it at arm's length, downscaled and off-centre", async () => {
  const twelve = "684512225445";
  const code = twelve + ean13CheckDigit(twelve);
  const big = ean13Pixels(code, 2, 80);
  // A frame as a phone hands it over: the code occupies a band, not the whole picture.
  const width = 960, height = 540, y0 = 190, x0 = 120;
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < big.height; y++) {
    for (let x = 0; x < big.width; x++) {
      const src = (y * big.width + x) * 4;
      const dst = ((y0 + y) * width + (x0 + x)) * 4;
      rgba[dst] = rgba[dst + 1] = rgba[dst + 2] = big.rgba[src];
    }
  }
  const read = decodeRgba(rgba, width, height);
  console.log(`framed at ${width}x${height}, decoder returned: ${read?.text ?? "nothing"} (${read?.format ?? "-"})`);
  expect(read?.text).toBe(code);
});
