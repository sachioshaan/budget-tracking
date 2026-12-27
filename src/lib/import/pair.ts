export type PairInput = {
  key: string;
  /** Which statement section the row came from. */
  section: string;
  /** Account the section is mapped to, if chosen yet. */
  accountId: string | null;
  date: string;
  amount: number;
  externalId?: string;
};

const DAY = 86_400_000;
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

/**
 * Pairs the two sides of transfers that both appear in one upload.
 * A shared bank reference wins; otherwise same amount, opposite sign, different
 * section, dates within 3 days (closest first). Returns row key -> partner key.
 */
export function pairTransfers(rows: PairInput[], maxDays = 3): Map<string, string> {
  const partner = new Map<string, string>();
  const free = (r: PairInput) => !partner.has(r.key);
  const canPair = (a: PairInput, b: PairInput) =>
    a.key !== b.key && a.section !== b.section && a.amount === -b.amount &&
    !(a.accountId && b.accountId && a.accountId === b.accountId);
  const link = (a: PairInput, b: PairInput) => { partner.set(a.key, b.key); partner.set(b.key, a.key); };

  for (const a of rows) {
    if (!free(a) || !a.externalId) continue;
    const b = rows.find((x) => free(x) && x.externalId === a.externalId && canPair(a, x));
    if (b) link(a, b);
  }
  for (const a of rows) {
    if (!free(a)) continue;
    let best: PairInput | null = null;
    for (const b of rows) {
      if (!free(b) || !canPair(a, b) || days(a.date, b.date) > maxDays) continue;
      if (!best || days(a.date, b.date) < days(a.date, best.date)) best = b;
    }
    if (best) link(a, best);
  }
  return partner;
}
