import { PDFDocument, StandardFonts } from "pdf-lib";

export type Text = { x: number; y: number; text: string; right?: boolean; size?: number };
export type PageSpec = { width?: number; height?: number; texts: Text[] };

/** Build a PDF whose text sits at exact coordinates (y measured from the top). */
export async function makePdf(pages: PageSpec[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const p of pages) {
    const w = p.width ?? 920, h = p.height ?? 1300;
    const page = doc.addPage([w, h]);
    for (const t of p.texts) {
      const size = t.size ?? 11;
      const width = font.widthOfTextAtSize(t.text, size);
      page.drawText(t.text, { x: t.right ? t.x - width : t.x, y: h - t.y, size, font });
    }
  }
  return doc.save();
}

/** Collects text at a moving y so fixtures read like the statement. */
export class Sheet {
  texts: Text[] = [];
  y = 0;
  at(y: number) { this.y = y; return this; }
  put(x: number, text: string, opts: { right?: boolean; size?: number } = {}, y = this.y) {
    this.texts.push({ x, y, text, ...opts });
    return this;
  }
  skip(dy: number) { this.y += dy; return this; }
  page(): PageSpec { return { texts: this.texts }; }
}
