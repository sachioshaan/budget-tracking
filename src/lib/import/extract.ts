import { groupLines } from "./lines.ts";
import type { Page } from "./types.ts";

type TextItem = { str: string; transform: number[]; width: number };
type PdfDoc = {
  numPages: number;
  getPage(n: number): Promise<{
    getViewport(o: { scale: number }): { width: number };
    getTextContent(): Promise<{ items: unknown[] }>;
  }>;
};

/** Turn a loaded pdf.js document into lines of positioned text tokens. */
export async function extractPages(doc: PdfDoc): Promise<Page[]> {
  const pages: Page[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const items = content.items.filter((i): i is TextItem => typeof (i as TextItem).str === "string");
    pages.push({ number: n, width: page.getViewport({ scale: 1 }).width, lines: groupLines(items) });
  }
  return pages;
}
