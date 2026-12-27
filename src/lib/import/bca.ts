import { clean, iso, monthNumber, parseEn, sum, yearFor } from "./lines.ts";
import type { Check, Line, Page, ParsedRow, ParsedSection, ParsedStatement, RowKind } from "./types.ts";

type Columns = { dateMax: number; cbgMin: number; amountMin: number; saldoMin: number; headerY: number };

function headerColumns(line: Line): Columns | null {
  const by = (s: string) => line.tokens.find((t) => t.str === s);
  const tanggal = by("TANGGAL"), ket = by("KETERANGAN"), cbg = by("CBG"), mutasi = by("MUTASI"), saldo = by("SALDO");
  if (!tanggal || !ket || !cbg || !mutasi || !saldo) return null;
  return {
    dateMax: tanggal.right + 8,
    cbgMin: cbg.x - 8,
    amountMin: (cbg.right + mutasi.x) / 2,
    saldoMin: (mutasi.right + saldo.x) / 2,
    headerY: line.y,
  };
}

export function isBca(pages: Page[]): boolean {
  return pages.some((p) => p.lines.some((l) => headerColumns(l)) && p.lines.some((l) => /REKENING TAHAPAN|TAHAPAN/.test(l.text)));
}

type Meta = { accountNo?: string; label?: string; month?: number; year?: number; owner?: string };

function readMeta(lines: Line[]): Meta {
  const meta: Meta = {};
  lines.forEach((l, i) => {
    let m = l.text.match(/NO\.\s*REKENING\s*:\s*(\d+)/);
    if (m) meta.accountNo = m[1];
    m = l.text.match(/PERIODE\s*:\s*([A-Za-z]+)\s+(\d{4})/);
    if (m) {
      meta.month = monthNumber(m[1]) ?? undefined;
      meta.year = Number(m[2]);
    }
    m = l.text.match(/(?:^|\s)KETERANGAN\s*:\s*(.+)$/);
    if (m) meta.label = clean(m[1]);
    // Owner name: the first line after the branch line ("KCP ...").
    if (/^KCP\b/.test(l.text) && lines[i + 1]) {
      const left = lines[i + 1].tokens.filter((t) => !/^NO\.|^REKENING|^:|^\d+$/.test(t.str));
      meta.owner = clean(left.map((t) => t.str).join(" ").replace(/NO\. REKENING.*/, ""));
    }
  });
  return meta;
}

const NOISE: RegExp[] = [
  /^(TRSF E-BANKING|BI-FAST|SWITCHING|TRANSAKSI DEBIT|KARTU DEBIT)\b/,
  /\b(CR|DB)\b(?= |$)/g,
  /\bBIF (TRANSFER (KE|DR)|BIAYA TXN KE)\b/g,
  /\b\d{4}\/FT\w+\/WS\d+\b/g,
  /\bTANGGAL\s*:\s*\d{2}\/\d{2}\b/g,
  /\bTGL:\s*\d{2}\/\d{2}\b/g,
  /\bMyBCA\b/g,
  /\b\d+\.\d{2}\b(?=\s|$)/g,
  /\bQR\s*\w*\b/g,
];

function counterparty(desc: string): string {
  let s = desc;
  for (const re of NOISE) s = s.replace(re, " ");
  s = s.replace(/\b\d{3}\b/g, " "); // bank code
  return clean(s);
}

function merchantFor(desc: string): string {
  const qr = desc.match(/\b0{3,}\.00\s*(.+)$/);
  if (/^TRANSAKSI DEBIT/.test(desc) && qr) return clean(qr[1]);
  if (/^KARTU DEBIT/.test(desc)) return clean(desc.replace(/^KARTU DEBIT/, "").replace(/\d{12,}/g, ""));
  if (/^(TRSF E-BANKING|BI-FAST)/.test(desc)) return counterparty(desc).slice(0, 60);
  return clean(desc).slice(0, 60);
}

function ownerRegex(owner?: string): RegExp | null {
  const words = (owner ?? "").toUpperCase().split(/\s+/).filter((w) => w.length > 2).slice(0, 2);
  return words.length === 2 ? new RegExp(`${words[0]}\\s+${words[1]}`) : null;
}

export function classify(desc: string, amount: number, ownerRe: RegExp | null) {
  const D = desc.toUpperCase();
  let kind: RowKind = amount > 0 ? "income" : "expense";
  let reason = kind === "income" ? "Money in" : "Money out";
  let categoryHint: string | undefined;

  if (/BIAYA ADM|BIAYA TXN/.test(D)) { reason = "Bank fee"; categoryHint = "Fees & Tax"; }
  else if (/^PAJAK/.test(D)) { reason = "Tax on interest"; categoryHint = "Fees & Tax"; }
  else if (/^BUNGA/.test(D)) { reason = "Interest"; categoryHint = "Interest"; }
  else if (/PINDAHKAN POKET|TOP UP POKET/.test(D)) { kind = "transfer"; reason = "Move between BCA pockets"; }
  else if (/^KARTU KREDIT\/PL/.test(D)) { kind = "transfer"; reason = "Credit card payment"; }
  else if (/DEPOSITO/.test(D)) { kind = "transfer"; reason = "Time deposit"; }
  else if (ownerRe && /^(TRSF E-BANKING|BI-FAST)/.test(D) && ownerRe.test(D)) {
    kind = "transfer"; reason = "Transfer to or from your own name";
  }
  return { kind, reason, categoryHint };
}

type Entry = { date: string; lines: Line[] };

export function parseBca(pages: Page[]): ParsedStatement {
  const warnings: string[] = [];
  const sections = new Map<string, ParsedSection & { totals: Record<string, number | undefined>; counts: Record<string, number | undefined> }>();
  let period = "";
  let owner: string | undefined;
  let periodY = 0, periodM = 0;

  for (const page of pages) {
    const hi = page.lines.findIndex((l) => headerColumns(l));
    if (hi < 0) continue;
    const cols = headerColumns(page.lines[hi])!;
    const meta = readMeta(page.lines.slice(0, hi));
    if (!meta.accountNo) { warnings.push(`Page ${page.number}: account number not found`); continue; }
    if (meta.month && meta.year) {
      periodM = meta.month; periodY = meta.year;
      period = `${meta.year}-${String(meta.month).padStart(2, "0")}`;
    }
    owner ??= meta.owner;

    let section = sections.get(meta.accountNo);
    if (!section) {
      section = { label: meta.label ?? "Main account", accountRef: meta.accountNo, rows: [], checks: [], totals: {}, counts: {} };
      sections.set(meta.accountNo, section);
    }
    const ownerRe = ownerRegex(owner);

    const finish = (e: Entry | null) => {
      if (!e) return;
      const tokens = e.lines.flatMap((l) => l.tokens);
      const desc = clean(tokens.filter((t) => t.x >= cols.dateMax && t.x < cols.cbgMin).map((t) => t.str).join(" "));
      const amtText = clean(tokens.filter((t) => t.x >= cols.amountMin && t.x < cols.saldoMin).map((t) => t.str).join(" "));
      const balText = clean(tokens.filter((t) => t.x >= cols.saldoMin).map((t) => t.str).join(" "));
      const bal = balText ? parseEn(balText) : null;

      if (/^SALDO AWAL/.test(desc)) { if (bal !== null) section!.opening = bal; return; }
      const m = amtText.match(/^([\d,]+\.\d{2})\s*(DB)?$/);
      if (!m) { warnings.push(`${meta.accountNo} ${e.date}: could not read amount "${amtText}" for "${desc.slice(0, 40)}"`); return; }
      const value = parseEn(m[1])!;
      const amount = m[2] ? -value : value;

      const [dd, mm] = e.date.split("/").map(Number);
      const postedDate = iso(yearFor(mm, periodY, periodM), mm, dd);
      let date = postedDate;
      const orig = desc.match(/TANGGAL\s*:\s*(\d{2})\/(\d{2})/);
      if (orig) date = iso(yearFor(Number(orig[2]), periodY, periodM), Number(orig[2]), Number(orig[1]));

      const c = classify(desc, amount, ownerRe);
      const row: ParsedRow = {
        date, postedDate, description: desc, merchant: merchantFor(desc), amount,
        kind: c.kind, reason: c.reason, categoryHint: c.categoryHint,
      };
      if (bal !== null) row.balanceAfter = bal;
      section!.rows.push(row);
    };

    let cur: Entry | null = null;
    for (const line of page.lines.slice(hi + 1)) {
      if (/Bersambung ke halaman/i.test(line.text)) continue;
      const sm = line.text.match(/^(SALDO AWAL|MUTASI CR|MUTASI DB|SALDO AKHIR)\s*:\s*([\d,]+\.\d{2})(?:\s+(\d+))?$/);
      if (sm) {
        finish(cur); cur = null;
        const v = parseEn(sm[2])!;
        if (sm[1] === "SALDO AKHIR") section.closing = v;
        if (sm[1] === "SALDO AWAL") section.opening ??= v;
        if (sm[1] === "MUTASI CR") { section.totals.cr = v; section.counts.cr = Number(sm[3]); }
        if (sm[1] === "MUTASI DB") { section.totals.db = v; section.counts.db = Number(sm[3]); }
        continue;
      }
      const dateTok = line.tokens.find((t) => t.x < cols.dateMax && /^\d{2}\/\d{2}$/.test(t.str));
      if (dateTok) { finish(cur); cur = { date: dateTok.str, lines: [line] }; }
      else if (cur) cur.lines.push(line);
    }
    finish(cur);
  }

  const out: ParsedSection[] = [];
  for (const s of sections.values()) {
    const checks: Check[] = [];
    const total = sum(s.rows.map((r) => r.amount));
    if (s.opening !== undefined && s.closing !== undefined) {
      checks.push({ name: "Opening + rows = closing balance", ok: s.opening + total === s.closing, expected: s.closing, actual: s.opening + total });
    } else checks.push({ name: "Opening and closing balance found", ok: false, note: "Statement summary not found" });

    const cr = s.rows.filter((r) => r.amount > 0), db = s.rows.filter((r) => r.amount < 0);
    const crSum = sum(cr.map((r) => r.amount)), dbSum = -sum(db.map((r) => r.amount));
    if (s.totals.cr !== undefined) checks.push({ name: "Credits total", ok: crSum === s.totals.cr, expected: s.totals.cr, actual: crSum });
    if (s.totals.db !== undefined) checks.push({ name: "Debits total", ok: dbSum === s.totals.db, expected: s.totals.db, actual: dbSum });
    if (s.counts.cr !== undefined) checks.push({ name: "Credit count", ok: cr.length === s.counts.cr, expected: s.counts.cr, actual: cr.length, advisory: true });
    if (s.counts.db !== undefined) checks.push({ name: "Debit count", ok: db.length === s.counts.db, expected: s.counts.db, actual: db.length, advisory: true });

    // Running balance printed on the statement must match after every row that shows one.
    let run = s.opening ?? 0, bad: string | null = null;
    for (const r of s.rows) {
      run += r.amount;
      if (r.balanceAfter !== undefined && r.balanceAfter !== run && !bad) bad = `${r.postedDate} "${r.description.slice(0, 40)}": statement ${r.balanceAfter}, computed ${run}`;
    }
    checks.push({ name: "Running balance matches statement", ok: !bad, note: bad ?? undefined });

    out.push({ label: s.label, accountRef: s.accountRef, opening: s.opening, closing: s.closing, rows: s.rows, checks });
  }

  return { bank: "bca", period, owner, accountRef: out[0]?.accountRef, sections: out, checks: [], warnings };
}
