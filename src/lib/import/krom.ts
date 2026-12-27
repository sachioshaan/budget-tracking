import { clean, iso, monthNumber, parseId, sum } from "./lines.ts";
import type { Check, Line, Page, ParsedRow, ParsedSection, ParsedStatement, RowKind } from "./types.ts";

export function isKrom(pages: Page[]): boolean {
  return pages.some((p) => p.lines.some((l) => /Krom Bank|krom\.id/i.test(l.text))) &&
    pages.some((p) => p.lines.some((l) => /No\. Rek\. ?\/ ?Acc\. No\./.test(l.text)));
}

type Cols = { detailX: number; typeX: number };

function tableHeader(line: Line): Cols | null {
  const starts = (re: RegExp) => line.tokens.find((t) => re.test(t.str));
  const date = starts(/^Tanggal & Waktu/), detail = starts(/^Detail Transaksi/), type = starts(/^Tipe Transaksi/);
  if (!date || !detail || !type) return null;
  return { detailX: detail.x, typeX: type.x };
}

const rp = (s: string): number | null => {
  const m = s.match(/^([+-]?)Rp([\d.]+(?:,\d{1,2})?)$/);
  if (!m) return null;
  const v = parseId(m[2]);
  return v === null ? null : m[1] === "-" ? -v : v;
};

function classify(type: string, name: string, amount: number, ownerRe: RegExp | null) {
  const T = type.toLowerCase();
  let kind: RowKind = amount > 0 ? "income" : "expense";
  let reason = kind === "income" ? "Money in" : "Money out";
  let categoryHint: string | undefined;
  const own = !!ownerRe && ownerRe.test(name.toUpperCase());

  if (T.startsWith("pemindahan saldo")) { kind = "transfer"; reason = "Move between Krom pockets"; }
  else if (T === "bunga") { reason = "Interest"; categoryHint = "Interest"; }
  else if (T === "pajak") { reason = "Tax on interest"; categoryHint = "Fees & Tax"; }
  else if (T.startsWith("pengembalian dana")) { reason = "Refund"; categoryHint = "Refund"; }
  else if (T.startsWith("transfer masuk") && /cashback/i.test(name)) { reason = "Cashback"; categoryHint = "Cashback"; }
  else if (T.startsWith("transfer") && own) { kind = "transfer"; reason = "Transfer to or from your own name"; }
  return { kind, reason, categoryHint };
}

type Draft = { lines: Line[] };

// Header and footer lines repeated on every page.
const PAGE_NOISE = /E-Statement|Halaman \d|support@krom\.id|Krom Bank|krom\.id|berizin|licensed and supervised|PENJAMIN|Rincian Transaksi/i;

export function parseKrom(pages: Page[]): ParsedStatement {
  const warnings: string[] = [];
  const sections: (ParsedSection & { incoming?: number; outgoing?: number })[] = [];
  let period = "";
  let owner: string | undefined;
  let periodY = 0;

  // Page 1 header: owner name and period.
  for (const p of pages) {
    p.lines.forEach((l, i) => {
      const per = l.text.match(/E-Statement\s+([A-Za-z]+)\s+(\d{4})/);
      if (per && !period) {
        const m = monthNumber(per[1]);
        if (m) { period = `${per[2]}-${String(m).padStart(2, "0")}`; periodY = Number(per[2]); }
      }
      const label = l.tokens.find((t) => /Account Owner/.test(t.str));
      const next = p.lines[i + 1];
      if (label && next && !owner) {
        const after = l.tokens.find((t) => t.x > label.x + 5);
        const to = after ? after.x - 2 : Infinity;
        owner = clean(next.tokens.filter((t) => t.x >= label.x - 2 && t.x < to).map((t) => t.str).join(" ")) || undefined;
      }
    });
  }
  const words = (owner ?? "").toUpperCase().split(/\s+/).filter((w) => w.length > 2).slice(0, 2);
  const ownerRe = words.length === 2 ? new RegExp(`${words[0]}\\s+${words[1]}`) : null;

  let section: (typeof sections)[number] | null = null;
  let cols: Cols | null = null;
  let draft: Draft | null = null;

  const finish = () => {
    if (!draft || !section || !cols) { draft = null; return; }
    const lines = draft.lines;
    const first = lines[0];
    const dateText = clean(first.tokens.filter((t) => t.x < cols!.detailX - 2).map((t) => t.str).join(" "));
    const dm = dateText.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    const amountTok = first.tokens.find((t) => rp(t.str) !== null);
    if (!dm || !amountTok) { warnings.push(`${section.label}: unreadable row "${first.text.slice(0, 60)}"`); draft = null; return; }
    const month = monthNumber(dm[2]);
    if (!month) { warnings.push(`${section.label}: unknown month "${dm[2]}"`); draft = null; return; }

    const detailText = (l: Line) =>
      clean(l.tokens.filter((t) => t.x >= cols!.detailX - 3 && t.x < cols!.typeX - 3).map((t) => t.str).join(" "));
    // Interest/tax breakdown lines inside a row are informational (already part of the amount).
    const detailLines = lines.map(detailText).filter((d) => d && !/^(Bunga|Pajak) ?\/ ?(Interest|Tax)/.test(d));
    const type = clean(first.tokens.filter((t) => t.x >= cols!.typeX - 3 && rp(t.str) === null).map((t) => t.str).join(" "));
    const name = detailLines[0] ?? "";
    let externalId: string | undefined;
    const notes: string[] = [];
    for (const d of detailLines.slice(1)) {
      const m = d.match(/^(?:.*\|\s*)?([A-Za-z0-9]{8,})$/);
      if (!externalId && m && !/\s/.test(m[1])) externalId = m[1];
      else if (d !== "-") notes.push(d);
    }
    const amount = rp(amountTok.str)!;
    const c = classify(type, name, amount, ownerRe);
    const date = iso(Number(dm[3]), month, Number(dm[1]));
    const row: ParsedRow = {
      date, postedDate: date, description: clean([name, ...notes].join(" ")), merchant: name, amount,
      externalId, kind: c.kind, reason: c.reason, categoryHint: c.categoryHint,
    };
    section.rows.push(row);
    draft = null;
  };

  for (const page of pages) {
    page.lines.forEach((line, i) => {
      const h = tableHeader(line);
      if (h) { finish(); cols = h; return; }

      if (/No\. Rek\. ?\/ ?Acc\. No\./.test(line.text)) {
        finish();
        const acc = line.text.match(/Acc\. No\.\s*([\d-]+)/);
        const title = page.lines[i - 1]?.text ?? "Pocket";
        section = { label: clean(title), accountRef: acc && acc[1] !== "-" ? acc[1] : undefined, rows: [], checks: [] };
        sections.push(section);
        return;
      }
      if (!section) return;

      const prev = line.text.match(/Previous Balance\s+Rp([\d.,]+)/);
      if (prev) { finish(); section.opening = parseId(prev[1]) ?? undefined; const inc = line.text.match(/Total Incoming\s+\+?Rp([\d.,]+)/); if (inc) section.incoming = parseId(inc[1]) ?? undefined; return; }
      const end = line.text.match(/Ending Balance\s+Rp([\d.,]+)/);
      if (end) { finish(); section.closing = parseId(end[1]) ?? undefined; const out = line.text.match(/Total Outgoing\s+-?Rp([\d.,]+)/); if (out) section.outgoing = parseId(out[1]) ?? undefined; return; }
      if (/Disclaimer/.test(line.text)) { finish(); section = null; return; }
      if (PAGE_NOISE.test(line.text) || !cols) return;

      const dateText = clean(line.tokens.filter((t) => t.x < cols!.detailX - 2).map((t) => t.str).join(" "));
      if (/^\d{1,2}\s+[A-Za-z]+\s+\d{4}$/.test(dateText)) { finish(); draft = { lines: [line] }; }
      else if (draft) (draft as Draft).lines.push(line);
    });
    finish();
  }
  finish();

  const out: ParsedSection[] = sections.map((s) => {
    const checks: Check[] = [];
    const total = sum(s.rows.map((r) => r.amount));
    if (s.opening !== undefined && s.closing !== undefined) {
      checks.push({ name: "Opening + rows = closing balance", ok: s.opening + total === s.closing, expected: s.closing, actual: s.opening + total });
    } else checks.push({ name: "Opening and closing balance found", ok: false });
    const inc = sum(s.rows.filter((r) => r.amount > 0).map((r) => r.amount));
    const outg = -sum(s.rows.filter((r) => r.amount < 0).map((r) => r.amount));
    if (s.incoming !== undefined) checks.push({ name: "Incoming total", ok: inc === s.incoming, expected: s.incoming, actual: inc });
    if (s.outgoing !== undefined) checks.push({ name: "Outgoing total", ok: outg === s.outgoing, expected: s.outgoing, actual: outg });
    return { label: s.label, accountRef: s.accountRef, opening: s.opening, closing: s.closing, rows: s.rows, checks };
  });
  void periodY;
  return { bank: "krom", period, owner, accountRef: out.find((s) => s.accountRef)?.accountRef, sections: out, checks: [], warnings };
}
