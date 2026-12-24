import { toSVG } from "bwip-js";

/** A real Code128 of the receipt number, drawn by a barcode generator rather than by hand:
    a scanner at the counter has to read it, so it is the same symbology a thermal printer emits. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const data = (url.searchParams.get("d") ?? "").replace(/[^\x20-\x7e]/g, "").slice(0, 40);
  if (!data) return new Response("missing data", { status: 400 });
  const height = Number(url.searchParams.get("h") ?? 12);
  const scale = Number(url.searchParams.get("s") ?? 2);
  const svg = toSVG({
    bcid: "code128",
    text: data,
    scale: Number.isFinite(scale) ? Math.min(4, Math.max(1, scale)) : 2,
    height: Number.isFinite(height) ? Math.min(30, Math.max(6, height)) : 12,
    includetext: false,
    paddingwidth: 0,
    paddingheight: 0,
  });
  return new Response(svg, {
    headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=31536000, immutable" },
  });
}
