import { makePdf, Sheet, type PageSpec } from "./make-pdf.ts";

// All names, numbers and amounts here are invented.
export type KromRow = {
  date: string; time: string; name: string; ref?: string; note?: string;
  type: string; typeEn: string; amount: number; breakdown?: [string, string][];
};
export type KromSection = { title: string; accountNo: string; opening: number; rows: KromRow[]; breakAfter?: number };

const c = (n: number) => Math.round(n * 100);
const idr = (cents: number) => {
  const a = Math.abs(cents);
  const whole = Math.floor(a / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${whole},${String(a % 100).padStart(2, "0")}`;
};
const signed = (cents: number) => `${cents < 0 ? "-" : "+"}Rp${idr(cents)}`;

const PS = { type: "Pemindahan Saldo", typeEn: "Balance Movement" };
export const UTAMA: KromSection = {
  title: "Tabungan Utama", accountNo: "770000000001", opening: c(1000),
  rows: [
    { date: "04 November 2026", time: "08.38 WIB", name: "Pencairan Saldo Kantong Extra", ref: "40007BF0000000000001", ...PS, amount: c(1422.18), breakdown: [["Bunga / Interest", "Rp3,97"], ["Pajak / Tax", "-Rp0,79"]] },
    { date: "04 November 2026", time: "08.44 WIB", name: "Tabungan", ref: "40007BF0000000000002", ...PS, amount: c(1_300_000) },
    { date: "04 November 2026", time: "08.44 WIB", name: "Tabungan", ref: "40007BF0000000000003", ...PS, amount: -c(1_300_000) },
    { date: "04 November 2026", time: "08.46 WIB", name: "Test User Owner", ref: "Bca | ec807B1793355196", type: "Transfer Keluar", typeEn: "Outgoing Transfer", amount: -c(2_284_970) },
    { date: "27 November 2026", time: "14.47 WIB", name: "Test User Owner", ref: "Bca | f7907B1795765640369", note: "-", type: "Transfer Masuk", typeEn: "Incoming Transfer", amount: c(10_355_085) },
    { date: "28 November 2026", time: "00.00 WIB", name: "Bunga", ref: "50007BF0000000000004", type: "Bunga", typeEn: "Interest", amount: c(1904.87) },
    { date: "28 November 2026", time: "00.00 WIB", name: "Pajak", ref: "60007BF0000000000005", type: "Pajak", typeEn: "Tax", amount: -c(380.97) },
    { date: "29 November 2026", time: "09.13 WIB", name: "Iconnet", ref: "1509AC41795918406326", type: "Tagihan", typeEn: "Bills", amount: -c(475_970) },
  ],
};
export const TABUNGAN: KromSection = {
  title: "Tabungan", accountNo: "770000000002", opening: c(5_000_000), breakAfter: 3,
  rows: [
    { date: "13 November 2026", time: "22.25 WIB", name: "Pt Dua Stompas Kreasi", ref: "QRIS07BF17945835485511", type: "Pembayaran QRIS", typeEn: "QRIS Payment", amount: -c(800_000) },
    { date: "25 November 2026", time: "21.09 WIB", name: "Shopee Indonesia", ref: "QRIS07BF17956157888993", type: "Pembayaran QRIS", typeEn: "QRIS Payment", amount: -c(151_688) },
    { date: "25 November 2026", time: "21.10 WIB", name: "Pengembalian Dana", ref: "QRIS07BF17956157888993", type: "Pengembalian Dana", typeEn: "Refund", amount: c(151_688) },
    { date: "30 November 2026", time: "11.44 WIB", name: "Kreasi Sudut Rasa Pt", ref: "Bca | c0707B1796013851", note: "DP RSVP 20Dec26 1900", type: "Transfer Keluar", typeEn: "Outgoing Transfer", amount: -c(150_000) },
    { date: "13 November 2026", time: "22.25 WIB", name: "Cashback Bonus", ref: "700oedh1794583556479", type: "Transfer Masuk", typeEn: "Incoming Transfer", amount: c(800) },
    { date: "27 November 2026", time: "14.47 WIB", name: "Tabungan Utama", ref: "40007BF1795765669118", ...PS, amount: c(10_355_085) },
  ],
};

const X = { date: 27, detail: 205, type: 560, amountRight: 897 };

function chrome(sh: Sheet, n: number) {
  sh.put(20, "krom", { size: 20 }, 40).put(905, "E-Statement November 2026", { right: true }, 40);
  sh.put(905, `Halaman ${n} dari 7 / Page ${n} of 7`, { right: true }, 58);
  sh.put(110, "PT Krom Bank Indonesia Tbk berizin dan diawasi oleh OJK dan BI", {}, 1240).put(810, "support@krom.id", {}, 1240).put(810, "krom.id", {}, 1256);
}

export async function buildKromPdf(sections: KromSection[] = [UTAMA, TABUNGAN], tamperClosing = 0) {
  const pages: PageSpec[] = [];

  // Page 1: owner and totals.
  const p1 = new Sheet();
  chrome(p1, 1);
  p1.put(18, "Pemilik Rekening /Account Owner", {}, 95).put(322, "Saldo Sebelumnya /Previous Balance", {}, 95).put(627, "Total Pemasukan /Total Incoming", {}, 95);
  p1.put(18, "Test User Owner", {}, 112).put(322, "Rp1.000,00", {}, 112).put(627, "+Rp0,00", {}, 112);
  p1.put(18, "No. Rek. Utama /Main Savings Acc. No", {}, 140).put(18, "770000000001", {}, 157);
  pages.push(p1.page());

  let sheet: Sheet | null = null;
  let page = 2;
  const tableHeader = (sh: Sheet, y: number) => {
    sh.put(X.date, "Tanggal & Waktu", {}, y).put(X.date, "Date & Time", {}, y + 12);
    sh.put(X.detail, "Detail Transaksi", {}, y).put(X.detail, "Transactions Detail", {}, y + 12);
    sh.put(X.type, "Tipe Transaksi", {}, y).put(X.type, "Transactions Type", {}, y + 12);
    sh.put(X.amountRight, "Jumlah", { right: true }, y).put(X.amountRight, "Amount", { right: true }, y + 12);
  };
  const flush = () => { if (sheet) { pages.push(sheet.page()); sheet = null; } };

  for (const s of sections) {
    flush();
    sheet = new Sheet();
    chrome(sheet, page++);
    sheet.put(16, "Rincian Transaksi /Transaction History", { size: 14 }, 95);
    sheet.put(16, s.title, { size: 13 }, 125).put(16, `No. Rek. /Acc. No. ${s.accountNo}`, { size: 8 }, 142);
    const inc = s.rows.filter((r) => r.amount > 0).reduce((a, r) => a + r.amount, 0);
    const out = s.rows.filter((r) => r.amount < 0).reduce((a, r) => a + r.amount, 0);
    const closing = s.opening + inc + out + tamperClosing;
    sheet.put(18, "Saldo Sebelumnya / Previous Balance", {}, 175).put(372, `Rp${idr(s.opening)}`, { right: true }, 175);
    sheet.put(551, "Total Pemasukan / Total Incoming", {}, 175).put(906, `+Rp${idr(inc)}`, { right: true }, 175);
    sheet.put(18, "Saldo Akhir / Ending Balance", {}, 192).put(372, `Rp${idr(closing)}`, { right: true }, 192);
    sheet.put(551, "Total Pengeluaran / Total Outgoing", {}, 192).put(906, `-Rp${idr(-out)}`, { right: true }, 192);
    tableHeader(sheet, 240);

    let y = 290;
    s.rows.forEach((r, i) => {
      if (s.breakAfter === i) {
        flush();
        sheet = new Sheet();
        chrome(sheet, page++);
        tableHeader(sheet, 100);
        y = 150;
      }
      sheet!.put(X.date, r.date, {}, y).put(X.detail, r.name, {}, y).put(X.type, r.type, {}, y).put(X.amountRight, signed(r.amount), { right: true }, y);
      sheet!.put(X.date, r.time, {}, y + 14).put(X.type, r.typeEn, {}, y + 14);
      let dy = 14;
      if (r.ref) sheet!.put(X.detail, r.ref, {}, y + dy);
      if (r.note) { dy += 14; sheet!.put(X.detail, r.note, {}, y + dy); }
      let extra = 0;
      for (const [label, val] of r.breakdown ?? []) {
        extra += 16;
        sheet!.put(213, label, {}, y + dy + extra).put(X.amountRight, val, { right: true }, y + dy + extra);
      }
      y += dy + extra + 34;
    });
  }
  flush();
  const last = new Sheet();
  chrome(last, page);
  last.put(16, "Info Penting /Disclaimer", {}, 95).put(16, "1. Laporan ini dibuat oleh sistem sesuai transaksi nasabah.", {}, 120);
  pages.push(last.page());
  return makePdf(pages);
}
