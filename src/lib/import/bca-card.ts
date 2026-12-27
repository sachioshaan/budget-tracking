import { clean, iso, monthNumber, parseId, sum, yearFor } from "./lines.ts";
import type { Check, Page, ParsedRow, ParsedSection, ParsedStatement } from "./types.ts";

export function isBcaCard(pages: Page[]): boolean {
  const text = pages.flatMap((p) => p.lines.map((l) => l.text)).join("\n");
  return /REKENING KARTU KREDIT/.test(text) && /TAGIHAN BARU/.test(text);
}

const IDR = /^[\d.]+$/;
const num = (s: string) => parseId(s);

/** Credit card statement. Purchases are negative (debt grows), payments positive. */
export function parseBcaCard(pages: Page[]): ParsedStatement {
  const warnings: string[] = [];
  const checks: Check[] = [];
  const lines = pages.flatMap((p) => p.lines.map((l) => ({ ...l, page: p })));
  const all = lines.map((l) => l.text).join("\n");

  const d = all.match(/TANGGAL REKENING\s*:\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  const periodMonth = d ? monthNumber(d[2]) : null;
  if (!d || !periodMonth) warnings.push("Statement date (TANGGAL REKENING) not found");
  const periodY = d ? Number(d[3]) : new Date().getFullYear();
  const period = d && periodMonth ? `${periodY}-${String(periodMonth).padStart(2, "0")}` : "";
  const owner = clean((all.match(/^\d{4}-\d{2}XX-XXXX-\d{4}\s+(.+)$/m) ?? [])[1] ?? "") || undefined;
  const customer = (all.match(/NOMOR CUSTOMER\s*:\s*(\d+)/) ?? [])[1];

  // Summary table: previous bill, payments, purchases, fees, new bill.
  let summary: number[] | null = null;
  const hi = lines.findIndex((l) => /TAGIHAN SEBELUMNYA/.test(l.text) && /PEMBELANJAAN/.test(l.text));
  if (hi >= 0) {
    for (let i = hi + 1; i < Math.min(hi + 4, lines.length); i++) {
      const nums = lines[i].tokens.filter((t) => IDR.test(t.str)).map((t) => num(t.str)!);
      if (nums.length >= 5) { summary = nums.slice(0, 5); break; }
    }
  }
  if (!summary) warnings.push("Statement summary table not found");

  const sections: (ParsedSection & { prev?: number; subtotal?: number })[] = [];
  let cur: (typeof sections)[number] | null = null;
  let pendingLabel = "";
  let last: ParsedRow | null = null;

  lines.forEach((l, i) => {
    const t = l.text;
    if (/^%\s*SUKU BUNGA PEMBELANJAAN/.test(t) && !pendingLabel) { pendingLabel = clean(lines[i - 1]?.text ?? ""); return; }
    if (/^%\s*SUKU BUNGA/.test(t)) return;

    const prev = t.match(/^SALDO SEBELUMNYA\s+([\d.]+)$/);
    if (prev) {
      cur = { label: pendingLabel || "Card", rows: [], checks: [], prev: num(prev[1]) ?? 0 };
      cur.opening = -(cur.prev ?? 0);
      sections.push(cur);
      pendingLabel = ""; last = null;
      return;
    }
    if (!cur) return;

    const card = t.match(/^(\d{4}-\d{2}XX-XXXX-\d{4})\b/);
    if (card) { cur.accountRef = card[1]; return; }

    const st = t.match(/^SUBTOTAL\s+([\d.]+)$/);
    if (st) { cur.subtotal = num(st[1]) ?? undefined; cur.closing = -(cur.subtotal ?? 0); last = null; return; }
    if (/^SUBTOTAL TRANSAKSI|^TOTAL\b/.test(t)) { last = null; return; }

    const m = t.match(/^(\d{2})-([A-Z]{3})\s+(\d{2})-([A-Z]{3})\s+(.+)$/);
    if (m) {
      const rest = m[5];
      const am = rest.match(/(?:^|\s)([\d.]+)(\s+CR)?$/);
      const mo = monthNumber(m[2]), pm = monthNumber(m[4]);
      if (!am || !mo || !pm) { warnings.push(`${cur.label}: unreadable row "${t.slice(0, 60)}"`); last = null; return; }
      const value = num(am[1])!;
      const desc = clean(rest.slice(0, rest.length - am[0].length));
      const date = iso(yearFor(mo, periodY, periodMonth ?? 12), mo, Number(m[1]));
      const postedDate = iso(yearFor(pm, periodY, periodMonth ?? 12), pm, Number(m[3]));
      const isPayment = !!am[2];
      const inst = desc.match(/CICILAN BCA KE (\d+) DARI (\d+)/);
      const row: ParsedRow = {
        date, postedDate, description: desc, merchant: desc.replace(/^CICILAN BCA KE \d+ DARI \d+,?\s*/, ""),
        amount: isPayment ? value : -value,
        kind: isPayment ? "transfer" : "expense",
        reason: isPayment ? "Card payment from your account" : inst ? `Installment ${inst[1]} of ${inst[2]}` : "Card purchase",
      };
      if (inst) row.installment = { n: Number(inst[1]), of: Number(inst[2]) };
      if (/BIAYA|BUNGA|MATERAI|PPN|DENDA/.test(desc) && !isPayment) row.categoryHint = "Fees & Tax";
      cur.rows.push(row);
      last = row;
      return;
    }
    // Continuation, e.g. "(USD 22,20 X 18.681,04)".
    if (last && /^\(.*\)$/.test(t)) { last.description = clean(`${last.description} ${t}`); return; }
  });

  const outSections: ParsedSection[] = sections.map((s) => {
    const c: Check[] = [];
    const total = sum(s.rows.map((r) => r.amount));
    if (s.opening !== undefined && s.closing !== undefined) {
      c.push({ name: "Previous balance + rows = card subtotal", ok: s.opening + total === s.closing, expected: s.closing, actual: s.opening + total });
    } else c.push({ name: "Card subtotal found", ok: false });
    return { label: s.label, accountRef: s.accountRef, opening: s.opening, closing: s.closing, rows: s.rows, checks: c };
  });

  const rows = outSections.flatMap((s) => s.rows);
  if (summary) {
    const [prevBill, payments, purchases, fees, newBill] = summary;
    const paid = sum(rows.filter((r) => r.amount > 0).map((r) => r.amount));
    const bought = -sum(rows.filter((r) => r.amount < 0).map((r) => r.amount));
    checks.push({ name: "Payments total", ok: paid === payments, expected: payments, actual: paid });
    checks.push({ name: "Purchases total", ok: bought === purchases, expected: purchases, actual: bought });
    checks.push({ name: "Previous bill - payments + purchases + fees = new bill", ok: prevBill - payments + purchases + fees === newBill, expected: newBill, actual: prevBill - payments + purchases + fees });
  }

  return { bank: "bca_card", period, owner, accountRef: customer, sections: outSections, checks, warnings };
}
