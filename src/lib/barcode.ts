import { BarcodeFormat, QRCodeWriter } from "@zxing/library";

/**
 * A code for a label, drawn as SVG so it prints at whatever size the label has
 * without a picture to resample. The plan calls for 2D codes (ZXing), and a QR
 * carries the item code, batch and expiry in one square.
 */
export function barcodeSvg(text: string, opts: { module?: number; quiet?: number } = {}): string {
  const module = opts.module ?? 4;
  const quiet = opts.quiet ?? 4;
  const matrix = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 1, 1, new Map());
  const size = matrix.getWidth();
  let cells = "";
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (matrix.get(x, y)) {
        cells += `<rect x="${quiet + x}" y="${quiet + y}" width="1" height="1" />`;
      }
    }
  }
  const total = (size + quiet * 2) * module;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${total}" viewBox="0 0 ${size + quiet * 2} ${size + quiet * 2}" role="img" aria-label="${text}"><g fill="#000">${cells}</g></svg>`;
}
