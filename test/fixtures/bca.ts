import { makePdf, Sheet, type PageSpec } from "./make-pdf.ts";

// All names, numbers and amounts here are invented.
export type BcaEntry = {
  date: string; type: string; details: string[]; amount: number; cbg?: string; dbSeparate?: boolean;
};
export type BcaSection = { accountNo: string; label?: string; opening: number; entries: BcaEntry[] };

const c = (n: number) => Math.round(n * 100);
const fmt = (cents: number) =>
  (Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const MAIN: BcaSection = {
  accountNo: "1234567890",
  opening: c(1_000_000),
  entries: [
    { date: "02/11", type: "TRSF E-BANKING CR", details: ["0211/FTSAI/WS95271", "3000000.00", "PINDAHKAN POKET", "General Saving", "TEST USER OWN"], amount: c(3_000_000) },
    { date: "02/11", type: "TRANSAKSI DEBIT", details: ["TGL: 02/11", "QR 008", "00000.00Tepi Coffe"], amount: -c(676_500) },
    { date: "02/11", type: "BIAYA ADM", details: [], amount: -c(10_000), cbg: "0998" },
    { date: "02/11", type: "BI-FAST DB", details: ["BIF TRANSFER KE", "019", "ANGGELINA", "MyBCA"], amount: -c(30_000), dbSeparate: true },
    { date: "02/11", type: "BI-FAST DB", details: ["BIF BIAYA TXN KE", "019", "ANGGELINA", "MyBCA"], amount: -c(2_500) },
    { date: "02/11", type: "TRSF E-BANKING DB", details: ["0211/FTSCY/WS95271", "160000.00", "ASTI TIFANNY"], amount: -c(160_000) },
    { date: "04/11", type: "TRSF E-BANKING DB", details: ["TANGGAL :03/11", "0311/FTSCY/WS95271", "100000.00", "OPTCG", "ADHAM HARRIS"], amount: -c(100_000) },
    { date: "04/11", type: "TRANSAKSI DEBIT", details: ["TGL: 04/11", "QR 002", "00000.00SPBU 34-13"], amount: -c(72_580) },
    { date: "05/11", type: "BI-FAST CR", details: ["BIF TRANSFER DR", "459", "TEST USER OWN"], amount: c(2_284_970) },
    { date: "05/11", type: "KARTU KREDIT/PL", details: ["1105 WSID952710051", "0100 BCA CARD", "0000000012345678", "TEST USER OWN"], amount: -c(500_000) },
    { date: "06/11", type: "TRSF E-BANKING DB", details: ["0611/FTFVA/WS95271", "39010/DANA", "-", "-", "87883697361"], amount: -c(230_000) },
    { date: "07/11", type: "TRANSAKSI DEBIT", details: ["TGL: 07/11", "QR 014", "00000.00PARADISE F"], amount: -c(130_000) },
    { date: "07/11", type: "TRANSAKSI DEBIT", details: ["TGL: 07/11", "QR 014", "00000.00PARADISE F"], amount: -c(130_000) },
    { date: "30/11", type: "BUNGA", details: [], amount: 67766 },
    { date: "30/11", type: "PAJAK BUNGA", details: [], amount: -13553 },
  ],
};

export const POCKET: BcaSection = {
  accountNo: "888000000001",
  label: "GENERAL SAVING",
  opening: c(3_000_000),
  entries: [
    { date: "02/11", type: "TRSF E-BANKING DB", details: ["2211/FTSAI/WS95271", "3000000.00", "PINDAHKAN POKET", "TEST USER OWN"], amount: -c(3_000_000) },
    { date: "30/11", type: "BUNGA POKET", details: [], amount: 1194 },
  ],
};

const X = { date: 57, type: 138, detail: 302, cbg: 485, amountRight: 678, saldoRight: 883 };
const ROWS_PER_PAGE = 8;

/** `tamperClosing` shifts the printed closing balance, to simulate a misread or damaged statement. */
export async function buildBcaPdf(sections: BcaSection[] = [MAIN, POCKET], period = "NOVEMBER 2026", tamperClosing = 0) {
  const pages: PageSpec[] = [];
  for (const s of sections) {
    const chunks: BcaEntry[][] = [];
    for (let i = 0; i < s.entries.length; i += ROWS_PER_PAGE) chunks.push(s.entries.slice(i, i + ROWS_PER_PAGE));
    let running = s.opening;
    const total = chunks.length;
    chunks.forEach((chunk, ci) => {
      const sh = new Sheet();
      sh.put(300, "REKENING TAHAPAN XPRESI", { size: 20 }, 60);
      sh.put(48, "KCP TEST BRANCH", {}, 107).put(48, "TEST USER OWNER", {}, 132);
      sh.put(510, "NO. REKENING", {}, 132).put(650, ":", {}, 132).put(680, s.accountNo, {}, 132);
      sh.put(510, "HALAMAN", {}, 157).put(650, ":", {}, 157).put(680, `${pages.length + 1} / 25`, {}, 157);
      sh.put(510, "PERIODE", {}, 182).put(650, ":", {}, 182).put(680, period, {}, 182);
      sh.put(510, "MATA UANG", {}, 207).put(650, ":", {}, 207).put(680, "IDR", {}, 207);
      if (s.label) {
        sh.put(510, "FASILITAS", {}, 232).put(650, ":", {}, 232).put(680, "POKET RUPIAH - MENABUNG", {}, 232);
        sh.put(510, "KETERANGAN", {}, 257).put(650, ":", {}, 257).put(680, s.label, {}, 257);
      }
      sh.put(48, "CATATAN:", {}, 300);
      // Table header
      sh.put(52, "TANGGAL", {}, 380).put(255, "KETERANGAN", {}, 380).put(470, "CBG", {}, 380).put(560, "MUTASI", {}, 380).put(765, "SALDO", {}, 380);

      let y = 420;
      if (ci === 0) {
        sh.put(X.date, "01/11", {}, y).put(X.type, "SALDO AWAL", {}, y).put(X.saldoRight, fmt(s.opening), { right: true }, y);
        y += 28;
      }
      chunk.forEach((e, ei) => {
        running += e.amount;
        const next = chunk[ei + 1];
        const lastOfDay = !next || next.date !== e.date;
        sh.put(X.date, e.date, {}, y).put(X.type, e.type, {}, y);
        if (e.details[0]) sh.put(X.detail, e.details[0], {}, y);
        if (e.cbg) sh.put(X.cbg, e.cbg, {}, y);
        const num = fmt(e.amount);
        if (e.amount < 0 && e.dbSeparate) {
          sh.put(X.amountRight - 25, num, { right: true }, y).put(X.amountRight - 15, "DB", {}, y);
        } else sh.put(X.amountRight, e.amount < 0 ? `${num} DB` : num, { right: true }, y);
        if (lastOfDay) sh.put(X.saldoRight, fmt(running), { right: true }, y);
        e.details.slice(1).forEach((d, di) => sh.put(X.detail, d, {}, y + 14 * (di + 1)));
        y += 14 * Math.max(1, e.details.length) + 14;
      });
      if (ci < total - 1) sh.put(620, "Bersambung ke halaman berikut", {}, 1250);
      else {
        const cr = s.entries.filter((e) => e.amount > 0), db = s.entries.filter((e) => e.amount < 0);
        const crSum = cr.reduce((a, e) => a + e.amount, 0), dbSum = -db.reduce((a, e) => a + e.amount, 0);
        y += 30;
        const row = (label: string, val: string, count?: number) => {
          sh.put(324, label, {}, y).put(410, ":", {}, y).put(572, val, { right: true }, y);
          if (count !== undefined) sh.put(640, String(count), {}, y);
          y += 18;
        };
        row("SALDO AWAL", fmt(s.opening));
        row("MUTASI CR", fmt(crSum), cr.length);
        row("MUTASI DB", fmt(dbSum), db.length);
        row("SALDO AKHIR", fmt(running + tamperClosing));
      }
      pages.push(sh.page());
    });
  }
  return makePdf(pages);
}
