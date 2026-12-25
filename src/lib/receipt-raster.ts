"use client";

import { BarcodeFormat, QRCodeWriter } from "@zxing/library";
import type { Bitmap } from "./escpos";
import { fmtDateTime } from "@/lib/dates";
import { buildRasterJob, toBase64 } from "./escpos";
import type { PendingSale } from "./types";
import { egp } from "./money";

export type Line = { text: string; size?: number; bold?: boolean; align?: "start" | "center" | "end"; barcode?: string };

const FONT = (size: number, bold = false) => `${bold ? "600 " : ""}${size}px system-ui, "Noto Sans Arabic", Tahoma, sans-serif`;

/** Draw receipt lines on a canvas and threshold them into a 1-bit bitmap at printer width. */
export function rasterize(lines: Line[], widthDots = 576, margin = 12): Bitmap {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas_unavailable");

  const wrapped: { text: string; size: number; bold: boolean; align: string; barcode?: string }[] = [];
  for (const line of lines) {
    if (line.barcode) { wrapped.push({ text: "", size: 160, bold: false, align: "center", barcode: line.barcode }); continue; }
    const size = line.size ?? 26;
    ctx.font = FONT(size, line.bold);
    const maxWidth = widthDots - margin * 2;
    const words = line.text.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        wrapped.push({ text: current, size, bold: !!line.bold, align: line.align ?? "start" });
        current = word;
      } else {
        current = candidate;
      }
    }
    wrapped.push({ text: current, size, bold: !!line.bold, align: line.align ?? "start" });
  }

  const lineHeight = (size: number) => Math.round(size * 1.5);
  const height = wrapped.reduce((h, l) => h + (l.barcode ? l.size + 16 : lineHeight(l.size)), margin * 2);

  canvas.width = widthDots;
  canvas.height = height;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, widthDots, height);
  c.fillStyle = "#000";
  c.textBaseline = "top";
  c.direction = "rtl";

  let y = margin;
  for (const line of wrapped) {
    if (line.barcode) {
      const matrix = new QRCodeWriter().encode(line.barcode, BarcodeFormat.QR_CODE, line.size, line.size);
      const x = Math.floor((widthDots - matrix.getWidth()) / 2);
      for (let row = 0; row < matrix.getHeight(); row += 1) {
        for (let col = 0; col < matrix.getWidth(); col += 1) {
          if (matrix.get(col, row)) c.fillRect(x + col, y + row, 1, 1);
        }
      }
      y += line.size + 16;
      continue;
    }
    c.font = FONT(line.size, line.bold);
    c.textAlign = line.align === "center" ? "center" : line.align === "end" ? "left" : "right";
    const x = line.align === "center" ? widthDots / 2 : line.align === "end" ? margin : widthDots - margin;
    c.fillText(line.text, x, y);
    y += lineHeight(line.size);
  }

  const image = c.getImageData(0, 0, widthDots, height).data;
  const pixels = new Uint8Array(widthDots * height);
  for (let i = 0; i < widthDots * height; i += 1) {
    const a = image[i * 4 + 3];
    const lum = 0.299 * image[i * 4] + 0.587 * image[i * 4 + 1] + 0.114 * image[i * 4 + 2];
    pixels[i] = a > 40 && lum < 140 ? 1 : 0;
  }
  return { widthDots, heightDots: height, pixels };
}

export function saleLines(
  sale: PendingSale,
  header: string,
  footer: string,
  branchName: string,
  cashier: string,
): Line[] {
  const lines: Line[] = [
    { text: header || "صيدلية", size: 30, bold: true, align: "center" },
    { text: branchName, size: 24, align: "center" },
    { text: fmtDateTime(sale.created_at), size: 22, align: "center" },
    { text: `كاشير: ${cashier}`, size: 22, align: "center" },
    { text: `رقم الإيصال: ${sale.receipt_no ?? "—"}`, size: 22, bold: true, align: "center" },
    { text: "--------------------------------", size: 22, align: "center" },
  ];
  for (const l of sale.lines) {
    lines.push({ text: l.name_snapshot, size: 24, bold: true });
    lines.push({ text: `${l.qty} × ${egp(l.unit_price, "ar")}   ${egp(l.line_total, "ar")}`, size: 22 });
  }
  lines.push({ text: "--------------------------------", size: 22, align: "center" });
  lines.push({ text: `الإجمالي قبل الضريبة  ${egp(sale.subtotal, "ar")}`, size: 22 });
  if (sale.discount > 0) lines.push({ text: `خصم  ${egp(-sale.discount, "ar")}`, size: 22 });
  lines.push({ text: `الضريبة  ${egp(sale.tax_total, "ar")}`, size: 22 });
  lines.push({ text: `الإجمالي  ${egp(sale.total, "ar")}`, size: 30, bold: true });
  lines.push({ text: `المدفوع  ${egp(sale.paid_total, "ar")}`, size: 22 });
  lines.push({ text: `الباقي  ${egp(sale.change_due, "ar")}`, size: 22 });
  lines.push({ text: "--------------------------------", size: 22, align: "center" });
  if (sale.receipt_no) lines.push({ text: "", barcode: sale.receipt_no, size: 160, align: "center" });
  lines.push({ text: footer || "شكراً لتعاملكم معنا", size: 22, align: "center" });
  return lines;
}

export function receiptJobBase64(lines: Line[], widthDots = 576): string {
  const bitmap = rasterize(lines, widthDots);
  return toBase64(buildRasterJob(bitmap));
}

/** Send bytes to an already-authorized USB thermal printer. Returns false when there is none. */
export async function sendViaUsb(bytes: Uint8Array): Promise<boolean> {
  const usb = (navigator as any).usb;
  if (!usb) return false;
  try {
    const devices = await usb.getDevices();
    if (!devices.length) return false;
    const device = devices[0];
    if (!device.opened) await device.open();
    const iface = device.configuration.interfaces[0];
    if (!iface.claimed) await device.claimInterface(iface.interfaceNumber);
    const endpoint = iface.alternate.endpoints.find((e: any) => e.direction === "out");
    if (!endpoint) return false;
    await device.transferOut(endpoint.endpointNumber, bytes);
    return true;
  } catch {
    return false;
  }
}
