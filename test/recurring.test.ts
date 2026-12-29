import { test } from "node:test";
import assert from "node:assert/strict";
import { describeSchedule, dueOccurrences, firstIndexOnOrAfter, nextDue, occurrence } from "../src/lib/recurring.ts";
import { makeT } from "../src/lib/i18n/core.ts";
import { goalForecast, observedMonthlyRate } from "../src/lib/goals.ts";

// These expectations are the same dates the database function produced in its own test.
test("occurrences never drift and clamp to the end of short months", () => {
  assert.deepEqual([0, 1, 2, 3, 12].map((n) => occurrence("2026-01-31", "monthly", 1, n)),
    ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2027-01-31"]);
  assert.deepEqual([0, 1, 3].map((n) => occurrence("2024-02-29", "yearly", 1, n)), ["2024-02-29", "2025-02-28", "2027-02-28"]);
  assert.deepEqual([0, 1, 2].map((n) => occurrence("2026-12-28", "weekly", 2, n)), ["2026-12-28", "2027-01-11", "2027-01-25"]);
  assert.deepEqual([0, 1, 2].map((n) => occurrence("2026-11-26", "monthly", 3, n)), ["2026-11-26", "2027-02-26", "2027-05-26"]);
});

test("a new schedule starts from today and does not backfill", () => {
  assert.equal(firstIndexOnOrAfter("2026-09-26", "monthly", 1, "2026-12-27"), 4); // 2027-01-26
  assert.equal(firstIndexOnOrAfter("2026-12-27", "monthly", 1, "2026-12-27"), 0);
  assert.equal(firstIndexOnOrAfter("2027-03-01", "monthly", 1, "2026-12-27"), 0);
});

test("due occurrences, next due date and end date", () => {
  const s = { start_on: "2026-11-05", frequency: "monthly" as const, every: 1, next_index: 0, ends_on: null };
  assert.deepEqual(dueOccurrences(s, "2026-12-27"), ["2026-11-05", "2026-12-05"]);
  assert.equal(nextDue({ ...s, next_index: 2 }), "2027-01-05");
  assert.equal(nextDue({ ...s, next_index: 2, ends_on: "2026-12-31" }), null);
  assert.deepEqual(dueOccurrences({ ...s, ends_on: "2026-11-30" }, "2026-12-27"), ["2026-11-05"]);
});

test("schedules read naturally", () => {
  assert.equal(describeSchedule("2026-11-26", "monthly", 1, makeT(null)), "Every month on the 26th");
  assert.equal(describeSchedule("2026-11-01", "monthly", 3, makeT(null)), "Every 3 months on the 1st");
  assert.equal(describeSchedule("2026-11-02", "monthly", 1, makeT(null)), "Every month on the 2nd");
  assert.equal(describeSchedule("2026-11-13", "monthly", 1, makeT(null)), "Every month on the 13th");
  assert.equal(describeSchedule("2026-12-28", "weekly", 2, makeT(null)), "Every 2 weeks on Monday");
  assert.equal(describeSchedule("2026-03-15", "yearly", 1, makeT(null)), "Every year on March 15");
});

test("goal forecast: done, on track, behind, and no savings yet", () => {
  const base = { target: 12_000_000_00, today: "2026-12-27" };
  assert.equal(goalForecast({ ...base, current: 12_000_000_00, targetDate: null, monthlyRate: 0 }).status, "done");

  // 6m left, saving 1m/month -> about 6 months; target in 8 months -> on track
  const ok = goalForecast({ ...base, current: 6_000_000_00, targetDate: "2027-08-27", monthlyRate: 1_000_000_00 });
  assert.equal(ok.status, "on_track");
  assert.ok(ok.projectedDate! > "2027-05-01" && ok.projectedDate! < "2027-07-15");
  assert.equal(Math.round(ok.pct), 50);

  // same pace but target in 3 months -> behind, and shows what is needed
  const late = goalForecast({ ...base, current: 6_000_000_00, targetDate: "2027-03-27", monthlyRate: 1_000_000_00 });
  assert.equal(late.status, "behind");
  assert.ok(late.requiredPerMonth! > 1_900_000_00 && late.requiredPerMonth! < 2_100_000_00);

  assert.equal(goalForecast({ ...base, current: 0, targetDate: "2027-03-27", monthlyRate: 0 }).status, "no_rate");
  assert.equal(goalForecast({ ...base, current: 0, targetDate: null, monthlyRate: 500 }).status, "no_deadline");
});

test("observed monthly rate from 90 days of movements", () => {
  assert.equal(observedMonthlyRate(3_000_000_00), Math.round(3_000_000_00 / (90 / 30.4375)));
  assert.ok(observedMonthlyRate(-1000) < 0);
});
