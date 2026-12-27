import { makePdf, Sheet } from "./make-pdf.ts";

// All names, numbers and amounts here are invented. Amounts are whole rupiah.
export type CardRow = { d1: string; d2: string; desc: string; amount: number; credit?: boolean; extra?: string };
export type CardSection = { title: string; card: string; previous: number; rows: CardRow[] };

export const CARD_A: CardSection = {
  title: "BCA TEST MASTERCARD", card: "5203-58XX-XXXX-1111", previous: 1_000_000,
  rows: [
    { d1: "27-NOV", d2: "28-NOV", desc: "GOOGLE OP TCG MOUNTAIN VIEWUS", amount: 84_360 },
    { d1: "01-DES", d2: "01-DES", desc: "KIRO PRO SEATTLE US", amount: 414_719, extra: "(USD 22,20 X 18.681,04)" },
    { d1: "13-DES", d2: "13-DES", desc: "CICILAN BCA KE 02 DARI 03, TRAVELOKA-140", amount: 190_507 },
    { d1: "27-NOV", d2: "28-NOV", desc: "PEMBAYARAN - MYBCA", amount: 1_000_000, credit: true },
  ],
};
export const CARD_B: CardSection = {
  title: "BCA TEST UNIONPAY", card: "6262-79XX-XXXX-2222", previous: 500_000,
  rows: [
    { d1: "01-DES", d2: "02-DES", desc: "GRAB SUBSCRIPTION* V4-2EBJAKARTA PUSA ID", amount: 9_000 },
    { d1: "05-DES", d2: "05-DES", desc: "SOGO,KGM JAKARTA UTARAID", amount: 1_104_800 },
    { d1: "05-DES", d2: "05-DES", desc: "SOGO,KGM JAKARTA UTARAID", amount: 1_104_800 },
    { d1: "27-NOV", d2: "28-NOV", desc: "PEMBAYARAN - MYBCA", amount: 500_000, credit: true },
  ],
};

const idr = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const AMT = 810;

export async function buildCardPdf(sections: CardSection[] = [CARD_A, CARD_B], tamperNewBill = 0) {
  const sh = new Sheet();
  sh.put(905, "REKENING KARTU KREDIT", { right: true, size: 18 }, 165);
  sh.put(92, "TEST USER OWNER", {}, 205);
  sh.put(475, "NOMOR CUSTOMER", {}, 205).put(668, ":", {}, 205).put(680, "12345678", {}, 205);
  sh.put(475, "TANGGAL REKENING", {}, 221).put(668, ":", {}, 221).put(680, "25 DESEMBER 2026", {}, 221);
  sh.put(475, "TANGGAL JATUH TEMPO", {}, 237).put(668, ":", {}, 237).put(680, "10 JANUARI 2027", {}, 237);

  sh.put(160, "TANGGAL", {}, 326).put(100, "TRANSAKSI", {}, 348).put(205, "PEMBUKUAN", {}, 348);
  sh.put(450, "KETERANGAN", {}, 337).put(715, "JUMLAH (RP)", {}, 337);

  let y = 392;
  let purchases = 0, payments = 0, prevBill = 0, newBill = 0;
  for (const s of sections) {
    sh.put(85, s.title, {}, y);
    sh.put(85, "% SUKU BUNGA PEMBELANJAAN (bln/thn) 1,75/21,00", {}, y + 18);
    sh.put(85, "% SUKU BUNGA TARIK TUNAI (bln/thn) 1,75/21,00", {}, y + 36);
    y += 78;
    sh.put(85, "SALDO SEBELUMNYA", {}, y).put(AMT, idr(s.previous), { right: true }, y);
    y += 17;
    sh.put(117, s.card, {}, y).put(306, "TEST USER OWNER", {}, y);
    y += 18;
    let bought = 0, paid = 0;
    for (const r of s.rows) {
      sh.put(117, r.d1, {}, y).put(220, r.d2, {}, y).put(306, r.desc, {}, y);
      sh.put(r.credit ? AMT - 10 : AMT, idr(r.amount), { right: true }, y);
      if (r.credit) sh.put(AMT - 4, "CR", {}, y);
      if (r.credit) paid += r.amount; else bought += r.amount;
      y += 18;
      if (r.extra) { sh.put(306, r.extra, {}, y); y += 18; }
      if (!r.credit && r === s.rows.filter((x) => !x.credit).at(-1)) {
        y += 4;
        sh.put(85, "SUBTOTAL TRANSAKSI", {}, y).put(AMT, idr(bought), { right: true }, y);
        y += 18;
      }
    }
    sh.put(85, "SUBTOTAL", {}, y).put(AMT, idr(s.previous + bought - paid), { right: true }, y);
    y += 40;
    purchases += bought; payments += paid; prevBill += s.previous; newBill += s.previous + bought - paid;
  }
  sh.put(85, "TOTAL", {}, y).put(AMT, idr(newBill), { right: true }, y);

  const h = 1060;
  sh.put(100, "TAGIHAN SEBELUMNYA", {}, h).put(245, "PEMBAYARAN/CR", {}, h).put(400, "PEMBELANJAAN", {}, h).put(555, "BIAYA ADM &", {}, h).put(690, "TAGIHAN BARU", {}, h);
  sh.put(555, "BUNGA", {}, h + 12);
  [prevBill, payments, purchases, 0, newBill + tamperNewBill].forEach((v, i) => sh.put(130 + i * 150, idr(v), {}, h + 40));
  return makePdf([sh.page()]);
}
