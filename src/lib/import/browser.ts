import { extractPages } from "./extract.ts";
import { parseStatement } from "./index.ts";
import type { ParsedStatement } from "./types.ts";

export type ReadResult = { statement: ParsedStatement } | { error: string };

/**
 * Reads a statement PDF entirely in the browser; the file is never uploaded.
 * `askPassword` is called when the PDF is protected (BCA statements often are).
 */
export async function readStatementFile(
  file: File,
  askPassword: (name: string, wrong: boolean) => string | null,
): Promise<ReadResult> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const data = new Uint8Array(await file.arrayBuffer());

  const task = pdfjs.getDocument({ data });
  task.onPassword = (update: (password: string) => void, reason: number) => {
    const pw = askPassword(file.name, reason === 2);
    if (pw === null) void task.destroy();
    else update(pw);
  };
  try {
    const doc = await task.promise;
    const pages = await extractPages(doc as unknown as Parameters<typeof extractPages>[0]);
    const statement = parseStatement(pages);
    if (!statement) return { error: "Not recognised as a BCA, BCA credit card, or Krom statement." };
    return { statement };
  } catch (e) {
    const name = (e as { name?: string }).name;
    if (name === "PasswordException") return { error: "The PDF is password protected and no valid password was given." };
    return { error: e instanceof Error ? e.message : "Could not read the PDF." };
  }
}
