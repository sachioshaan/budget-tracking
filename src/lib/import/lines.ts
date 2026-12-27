import type { Line, Token } from "./types.ts";

/** Group pdf.js text items into visual lines (same baseline), sorted top to bottom, left to right. */
export function groupLines(
  items: { str: string; transform: number[]; width: number }[],
  tolerance = 2.5,
): Line[] {
  const tokens: Token[] = items
    .filter((i) => i.str.trim() !== "")
    .map((i) => ({ str: i.str.trim(), x: i.transform[4], right: i.transform[4] + i.width, y: i.transform[5] }));
  // PDF y grows upward; sort so the top of the page comes first.
  tokens.sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: Line[] = [];
  for (const t of tokens) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - t.y) <= tolerance) last.tokens.push(t);
    else lines.push({ y: t.y, tokens: [t], text: "" });
  }
  for (const l of lines) {
    l.tokens.sort((a, b) => a.x - b.x);
    l.text = l.tokens.map((t) => t.str).join(" ");
  }
  return lines;
}

/** Text of the tokens whose left edge lies in [from, to). */
export function textBetween(line: Line, from: number, to: number): string {
  return line.tokens.filter((t) => t.x >= from && t.x < to).map((t) => t.str).join(" ").replace(/\s+/g, " ").trim();
}

export function findToken(line: Line, re: RegExp): Token | undefined {
  return line.tokens.find((t) => re.test(t.str));
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, januari: 1, feb: 2, february: 2, februari: 2, mar: 3, march: 3, maret: 3,
  apr: 4, april: 4, may: 5, mei: 5, jun: 6, june: 6, juni: 6, jul: 7, july: 7, juli: 7,
  aug: 8, agu: 8, agt: 8, august: 8, agustus: 8, sep: 9, sept: 9, september: 9,
  oct: 10, okt: 10, october: 10, oktober: 10, nov: 11, november: 11, dec: 12, des: 12, december: 12, desember: 12,
};

export function monthNumber(name: string): number | null {
  return MONTHS[name.trim().toLowerCase()] ?? null;
}

export function iso(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Year for a day/month that appears in a statement for period (periodYear, periodMonth).
 * A month later than the period month belongs to the previous year (a January
 * statement listing December items).
 */
export function yearFor(month: number, periodYear: number, periodMonth: number): number {
  return month > periodMonth ? periodYear - 1 : periodYear;
}

/** "1,234,567.89" (BCA) -> 123456789 */
export function parseEn(s: string): number | null {
  const m = s.trim().match(/^(-?)([\d,]+)(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const whole = Number(m[2].replace(/,/g, ""));
  const frac = Number((m[3] ?? "").padEnd(2, "0") || "0");
  const v = whole * 100 + frac;
  return m[1] ? -v : v;
}

/** "1.234.567,89" (Krom, credit card) -> 123456789 */
export function parseId(s: string): number | null {
  const m = s.trim().match(/^(-?)([\d.]+)(?:,(\d{1,2}))?$/);
  if (!m) return null;
  const whole = Number(m[2].replace(/\./g, ""));
  const frac = Number((m[3] ?? "").padEnd(2, "0") || "0");
  const v = whole * 100 + frac;
  return m[1] ? -v : v;
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function clean(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}
