import { PDFDocument, StandardFonts, rgb, type PDFImage } from "pdf-lib";
import type { Page } from "./layout";

const MM = 72 / 25.4;
const color = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
/** The built-in PDF fonts only hold Latin-1. Anything else becomes "?" instead of failing the document. */
const latin = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");

export async function renderPdf(pages: Page[], loadImage: (key: string) => Promise<{ bytes: Uint8Array; mime: string } | null>, title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title); doc.setProducer("Maktab"); doc.setCreator("Maktab");
  const regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const images = new Map<string, PDFImage | null>();
  for (const key of new Set(pages.flatMap((p) => p.items).flatMap((i) => (i.t === "image" ? [i.key] : [])))) {
    const f = await loadImage(key);
    try { images.set(key, !f ? null : f.mime === "image/png" ? await doc.embedPng(f.bytes) : f.mime === "image/jpeg" ? await doc.embedJpg(f.bytes) : null); } catch { images.set(key, null); }
  }
  for (const p of pages) {
    const page = doc.addPage([p.w * MM, p.h * MM]);
    const Y = (y: number) => (p.h - y) * MM;
    for (const i of p.items) {
      if (i.t === "text") {
        const font = i.bold ? bold : regular, s = latin(i.text), w = i.align === "start" || !i.align ? 0 : font.widthOfTextAtSize(s, i.pt);
        page.drawText(s, { x: i.x * MM - (i.align === "end" ? w : i.align === "middle" ? w / 2 : 0), y: Y(i.y), size: i.pt, font, color: color(i.color) });
      } else if (i.t === "line") page.drawLine({ start: { x: i.x1 * MM, y: Y(i.y1) }, end: { x: i.x2 * MM, y: Y(i.y2) }, thickness: i.w * MM, color: color(i.color), dashArray: i.dash ? [4, 3] : undefined });
      else if (i.t === "rect") page.drawRectangle({ x: i.x * MM, y: Y(i.y + i.h), width: i.w * MM, height: i.h * MM, color: color(i.fill) });
      else {
        const img = images.get(i.key); if (!img) continue;
        const k = Math.min((i.w * MM) / img.width, (i.h * MM) / img.height), w = img.width * k, h = img.height * k;
        page.drawImage(img, { x: i.x * MM + (i.align === "end" ? i.w * MM - w : i.align === "middle" ? (i.w * MM - w) / 2 : 0), y: Y(i.y) - h - (i.h * MM - h) / 2, width: w, height: h });
      }
    }
  }
  return doc.save();
}
