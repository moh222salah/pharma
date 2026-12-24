declare module "bwip-js" {
  /** bwip-js draws the barcode; it ships no types of its own. */
  export function toSVG(options: Record<string, unknown>): string;
  export function toBuffer(options: Record<string, unknown>): Buffer;
}
