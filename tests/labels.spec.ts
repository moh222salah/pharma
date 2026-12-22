import { expect, test } from "@playwright/test";
import { BarcodeFormat, BinaryBitmap, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";
import { barcodeSvg } from "../src/lib/barcode";

/**
 * A label code is only worth printing if a reader gets the right text back out of
 * it. This renders the same SVG the label uses and decodes it again.
 */
test("the code on a label decodes back to the item, batch and expiry", () => {
  const payload = "6221034000123|SURV-155722-0|2028-06-30";
  const svg = barcodeSvg(payload);
  expect(svg.startsWith("<svg")).toBeTruthy();

  const viewBox = svg.match(/viewBox="0 0 (\d+) (\d+)"/)!;
  const size = Number(viewBox[1]);
  const cells = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1" \/>/g)].map((m) => ({
    x: Number(m[1]), y: Number(m[2]),
  }));
  expect(cells.length).toBeGreaterThan(50);

  const scale = 4;
  const side = size * scale;
  // One byte per pixel: 0 is a dark module, 255 is paper.
  const luminance = new Uint8ClampedArray(side * side).fill(255);
  for (const c of cells) {
    for (let dy = 0; dy < scale; dy += 1) {
      for (let dx = 0; dx < scale; dx += 1) {
        const x = c.x * scale + dx;
        const y = c.y * scale + dy;
        luminance[y * side + x] = 0;
      }
    }
  }
  const source = new RGBLuminanceSource(luminance, side, side);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  const reader = new MultiFormatReader();
  reader.setHints(new Map([[2, [BarcodeFormat.QR_CODE]]]));
  const result = reader.decode(bitmap);
  expect(result.getText()).toBe(payload);
});
