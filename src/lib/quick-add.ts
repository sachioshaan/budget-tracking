// Understands lines such as "kopi 25rb kemarin", "gaji 8jt", "coffee 4.5k yesterday bca #work".

export type QuickAccount = { id: string; label: string };
export type QuickParse = {
  kind: "income" | "expense";
  /** Hundredths of IDR, or null when no amount was found. */
  amount: number | null;
  date: string;
  merchant: string;
  accountId: string | null;
  tags: string[];
};

const INCOME_WORDS = new Set(["gaji", "salary", "income", "bonus", "refund", "cashback", "terima", "diterima", "masuk", "thr", "dividen", "dividend", "bunga", "interest"]);
const TODAY_WORDS = new Set(["today", "hariini", "tadi"]);
const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4,
  mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, november: 11, des: 12, desember: 12, dec: 12, december: 12,
};

const DAY = 86_400_000;
const shift = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const iso = (y: number, m: number, d: number) => `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const validDate = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };

/** "25rb", "1,5jt", "4.5k", "Rp25.000", "25000" -> hundredths, or null. */
export function parseMoneyToken(raw: string): { amount: number; suffixed: boolean } | null {
  const s = raw.toLowerCase().replace(/^rp\.?/, "").replace(/^idr/, "");
  const m = s.match(/^(\d+(?:[.,]\d+)*)(rb|ribu|k|jt|juta|mio)?$/);
  if (!m) return null;
  const mult = m[2] ? (["rb", "ribu", "k"].includes(m[2]) ? 1_000 : 1_000_000) : 1;
  let num = m[1];
  if (m[2]) {
    // With a suffix a single separator is a decimal point: 1,5jt = 1.5 million, 4.5k = 4,500.
    num = num.replace(",", ".");
    if ((num.match(/\./g) ?? []).length > 1) return null;
    return { amount: Math.round(Number(num) * mult * 100), suffixed: true };
  }
  // Without a suffix, separators are thousands marks: 25.000 or 25,000.
  const grouped = /^\d{1,3}([.,]\d{3})+$/.test(num);
  const plain = /^\d+$/.test(num);
  if (!grouped && !plain) return null;
  return { amount: Number(num.replace(/[.,]/g, "")) * 100, suffixed: false };
}

export function parseQuickAdd(input: string, ctx: { today: string; accounts: QuickAccount[] }): QuickParse {
  const words = input.trim().split(/\s+/).filter(Boolean);
  const used = new Set<number>();
  let kind: "income" | "expense" = "expense";
  let date = ctx.today;
  let accountId: string | null = null;
  const tags: string[] = [];

  // Sign prefix.
  if (words[0]?.startsWith("+")) { kind = "income"; words[0] = words[0].slice(1); }
  else if (words[0]?.startsWith("-") && words[0].length > 1) { words[0] = words[0].slice(1); }

  // Amount: the last token that clearly looks like money.
  let amount: number | null = null;
  const candidates: { i: number; amount: number; strong: boolean }[] = [];
  words.forEach((w, i) => {
    const t = parseMoneyToken(w);
    if (!t) return;
    const strong = t.suffixed || /^(rp|idr)/i.test(w) || /[.,]/.test(w);
    if (strong || t.amount >= 100_000) candidates.push({ i, amount: t.amount, strong });
  });
  const pick = candidates.filter((c) => c.strong).at(-1) ?? candidates.at(-1);
  if (pick) { amount = pick.amount; used.add(pick.i); }

  const lower = words.map((w) => w.toLowerCase().replace(/[.,!]+$/, ""));
  // Dates.
  lower.forEach((w, i) => {
    if (used.has(i)) return;
    const next = lower[i + 1];
    if (w === "kemarin" || w === "yesterday") {
      date = shift(ctx.today, -1); used.add(i);
      if (next === "lusa") { date = shift(ctx.today, -2); used.add(i + 1); }
    } else if (w === "lusa") { date = shift(ctx.today, -2); used.add(i); }
    else if (TODAY_WORDS.has(w)) used.add(i);
    else if (w === "hari" && next === "ini") { used.add(i); used.add(i + 1); }
    else if (/^\d+$/.test(w) && (next === "hari" || next === "days" || next === "day") && (lower[i + 2] === "lalu" || lower[i + 2] === "ago")) {
      date = shift(ctx.today, -Number(w)); used.add(i); used.add(i + 1); used.add(i + 2);
    } else {
      const dm = w.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
      if (dm) {
        const [, d, m, y] = dm;
        const year = y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : Number(ctx.today.slice(0, 4));
        if (validDate(year, Number(m), Number(d))) {
          date = iso(year, Number(m), Number(d)); used.add(i);
          // "27/12" without a year in the future means last year.
          if (!y && date > ctx.today) date = iso(year - 1, Number(m), Number(d));
        }
      } else if (/^\d{1,2}$/.test(w) && next && MONTHS[next]) {
        const year = Number(ctx.today.slice(0, 4));
        if (validDate(year, MONTHS[next], Number(w))) {
          date = iso(year, MONTHS[next], Number(w)); used.add(i); used.add(i + 1);
          if (date > ctx.today) date = iso(year - 1, MONTHS[next], Number(w));
        }
      }
    }
  });

  // Tags and account names.
  words.forEach((w, i) => {
    if (used.has(i)) return;
    if (w.startsWith("#") && w.length > 1) { tags.push(w.slice(1)); used.add(i); }
  });
  // Account: the one whose name shares the most typed words; on a tie the shortest name
  // (so "bca" means "BCA - Main", and "bca general" means "BCA - General Saving").
  const accWords = (label: string) => label.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length >= 3);
  let best: { id: string; hits: number[]; len: number } | null = null;
  for (const a of ctx.accounts) {
    const names = accWords(a.label);
    const hits = lower.flatMap((w, i) => (!used.has(i) && names.includes(w) ? [i] : []));
    if (hits.length && (!best || hits.length > best.hits.length || (hits.length === best.hits.length && a.label.length < best.len))) {
      best = { id: a.id, hits, len: a.label.length };
    }
  }
  if (best) { accountId = best.id; best.hits.forEach((i) => used.add(i)); }

  // Income words flip the type but stay in the description.
  if (lower.some((w, i) => !used.has(i) && INCOME_WORDS.has(w))) kind = "income";

  const merchant = words.filter((_, i) => !used.has(i)).join(" ").replace(/^[-+]/, "").trim();
  return { kind, amount, date, merchant: merchant ? merchant[0].toUpperCase() + merchant.slice(1) : "", accountId, tags };
}
