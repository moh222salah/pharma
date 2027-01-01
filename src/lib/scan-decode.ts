/**
 * The decode path itself, apart from the camera: one function that turns pixels into digits.
 *
 * The sheet used to rely on whichever decoder the browser happened to offer. On a real phone that
 * meant a frame the native detector did not read and a wasm reader that never ran, so the camera
 * was live and nothing ever decoded. Here the native detector is asked for the formats explicitly,
 * and ZXing reads the same pixels when the native one is missing, throws, or has been quiet for a
 * while. The function is pure enough to test without a camera: give it pixels, get digits.
 */
import {
  BarcodeFormat, BinaryBitmap, ChecksumException, DecodeHintType, FormatException,
  HybridBinarizer, MultiFormatReader, NotFoundException, RGBLuminanceSource,
} from "@zxing/library";

/** The symbologies a pharmacy shelf actually carries, plus the 2D codes a pack may use. */
export const SCAN_FORMATS: BarcodeFormat[] = [
  BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.CODABAR,
  BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX,
];

/** The same list as the native detector's own names. */
export const NATIVE_FORMATS = [
  "ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "codabar", "qr_code", "data_matrix",
];

let reader: MultiFormatReader | null = null;
let nativeDetectorPromise: Promise<any | null> | null = null;
function zxing() {
  if (!reader) {
    reader = new MultiFormatReader();
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, SCAN_FORMATS);
    hints.set(DecodeHintType.TRY_HARDER, true);
    reader.setHints(hints);
  }
  return reader;
}
async function nativeDetector(): Promise<any | null> {
  const Native = (globalThis as { BarcodeDetector?: any }).BarcodeDetector;
  if (!Native) return null;
  if (!nativeDetectorPromise) {
    nativeDetectorPromise = (async () => {
      try {
        const supported: string[] = (await Native.getSupportedFormats?.()) ?? [];
        const wanted = NATIVE_FORMATS.filter((format) => supported.includes(format));
        return new Native(wanted.length ? { formats: wanted } : undefined);
      } catch { return null; }
    })();
  }
  return nativeDetectorPromise;
}

export type DecodeResult = { text: string; format: string; source: "native" | "zxing" } | null;

/** Pixels in, digits out. `rgba` is what a canvas gives us: four bytes per pixel, top row first. */
export function decodeRgba(rgba: Uint8ClampedArray, width: number, height: number): DecodeResult {
  if (width < 8 || height < 8 || rgba.length < width * height * 4) return null;
  // ZXing wants one luminance byte per pixel, and it wants it fast.
  const grey = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < grey.length; i++, p += 4) {
    grey[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  }
  try {
    const source = new RGBLuminanceSource(grey, width, height);
    const result = zxing().decodeWithState(new BinaryBitmap(new HybridBinarizer(source)));
    const text = result?.getText?.() ?? "";
    if (!text) return null;
    return { text, format: String(result.getBarcodeFormat?.() ?? ""), source: "zxing" };
  } catch (err) {
    // A frame with no code in it is the normal case, not an error worth surfacing.
    if (err instanceof NotFoundException || err instanceof ChecksumException || err instanceof FormatException) return null;
    return null;
  } finally {
    zxing().reset();
  }
}

/** The browser's own detector, asked for the formats by name, on the same pixels. */
export async function decodeCanvasNative(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<DecodeResult> {
  try {
    const detector = await nativeDetector();
    if (!detector) return null;
    const found = await detector.detect(canvas as any);
    const value = found?.[0]?.rawValue;
    if (!value) return null;
    return { text: String(value), format: String(found[0].format ?? ""), source: "native" };
  } catch {
    return null;
  }
}

/** One frame, both decoders: native first, ZXing always as the second pair of eyes. */
export async function decodeCanvas(canvas: HTMLCanvasElement): Promise<DecodeResult> {
  const viaNative = await decodeCanvasNative(canvas);
  if (viaNative) return viaNative;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !canvas.width || !canvas.height) return null;
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return decodeRgba(pixels.data, canvas.width, canvas.height);
}
