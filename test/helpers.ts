import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { extractPages } from "../src/lib/import/extract.ts";
import type { Page } from "../src/lib/import/types.ts";

export async function pagesFromPdf(bytes: Uint8Array): Promise<Page[]> {
  const doc = await pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true, verbosity: 0 }).promise;
  return extractPages(doc as unknown as Parameters<typeof extractPages>[0]);
}
