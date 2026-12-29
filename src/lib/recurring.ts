// Schedule math for recurring transactions. Mirrors recurring_occurrence() in the database;
// the tests pin both to the same dates.

import type { T } from "./i18n/core.ts";

export type Frequency = "weekly" | "monthly" | "yearly";

export type Schedule = {
  start_on: string;
  frequency: Frequency;
  every: number;
  next_index: number;
  ends_on: string | null;
};

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The n-th date of a schedule, always counted from the start date so a 31st never drifts. */
export function occurrence(start: string, frequency: Frequency, every: number, n: number): string {
  const [y, m, d] = start.split("-").map(Number);
  if (frequency === "weekly") return iso(Date.UTC(y, m - 1, d) + 7 * every * n * DAY);
  const months = (frequency === "yearly" ? 12 : 1) * every * n;
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
}

/** Smallest n whose date is on or after `date`. Used so a new schedule never backfills the past. */
export function firstIndexOnOrAfter(start: string, frequency: Frequency, every: number, date: string): number {
  let n = 0;
  while (occurrence(start, frequency, every, n) < date && n < 100_000) n++;
  return n;
}

/** The next date this schedule is due, or null once it has ended. */
export function nextDue(s: Schedule): string | null {
  const d = occurrence(s.start_on, s.frequency, s.every, s.next_index);
  return s.ends_on && d > s.ends_on ? null : d;
}

/** Occurrences that are due today or earlier and not yet posted (oldest first). */
export function dueOccurrences(s: Schedule, today: string, max = 12): string[] {
  const out: string[] = [];
  for (let n = s.next_index; out.length < max; n++) {
    const d = occurrence(s.start_on, s.frequency, s.every, n);
    if (d > today || (s.ends_on && d > s.ends_on)) break;
    out.push(d);
  }
  return out;
}

const ordinal = (n: number) => {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th"}`;
};
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function describeSchedule(start: string, frequency: Frequency, every: number, t: T): string {
  const [y, m, d] = start.split("-").map(Number);
  if (frequency === "weekly") {
    const day = t(WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]);
    return every === 1 ? t("Every week on {day}", { day }) : t("Every {n} weeks on {day}", { n: every, day });
  }
  if (frequency === "monthly") {
    return every === 1
      ? t("Every month on the {ordinal}", { ordinal: ordinal(d), day: d })
      : t("Every {n} months on the {ordinal}", { n: every, ordinal: ordinal(d), day: d });
  }
  const month = t(MONTHS[m - 1]);
  return every === 1 ? t("Every year on {month} {day}", { month, day: d }) : t("Every {n} years on {month} {day}", { n: every, month, day: d });
}
