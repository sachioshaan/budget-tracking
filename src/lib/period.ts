// Budget periods start on a configurable day (e.g. the 26th) and are named after
// the month they end in: with start day 26, 26 Oct - 25 Nov is "November 2026".

export const TIME_ZONE = "Asia/Jakarta";

export function today(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function budgetPeriod(dateIso: string, startDay: number) {
  const [y, m, d] = dateIso.split("-").map(Number);
  // Month index of the period start (0-based, may be -1 for January).
  const startMonth = d >= startDay ? m - 1 : m - 2;
  const start = Date.UTC(y, startMonth, startDay);
  // Day before the next period starts.
  const end = Date.UTC(y, startMonth + 1, startDay) - 86_400_000;
  const endDate = new Date(end);
  const label = endDate.toLocaleDateString("en-US", {
    month: "long", year: "numeric", timeZone: "UTC",
  });
  return { start: iso(start), end: iso(end), label };
}
