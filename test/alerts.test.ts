import { test } from "node:test";
import assert from "node:assert/strict";
import { makeT } from "../src/lib/i18n/core.ts";
import { buildAlerts } from "../src/lib/alerts.ts";
import { buildLines, type Budget, type Period } from "../src/lib/budget.ts";

const P: Period = { start: "2026-12-26", end: "2027-01-25", label: "January 2027" };
const b = (id: string, amount: number): Budget => ({ id, category_id: id, type: "recurring_fixed", amount, starts_on: "2026-01-01", ends_on: null });
const named = (lines: ReturnType<typeof buildLines>) => lines.map((l) => ({ ...l, categoryName: l.budget.id }));
const money = (n: number) => `Rp${n / 100}`;
const exp = (cat: string, amount: number) => ({ category_id: cat, occurred_on: "2027-01-02", amount: -amount });

test("budget alerts: over, near the limit, heading over, and fine", () => {
  const lines = named(buildLines(
    [b("over", 100_00), b("near", 100_00), b("pace", 100_00), b("fine", 100_00)], [],
    [exp("over", 120_00), exp("near", 85_00), exp("pace", 40_00), exp("fine", 5_00)], P, "2027-01-04"));
  const alerts = buildAlerts({ lines, thresholdPct: 80, dueRules: [], deposits: [], goals: [], today: "2027-01-04", money, t: makeT(null) });
  const by = (id: string) => alerts.find((a) => a.id.endsWith(id));
  assert.equal(by("over")?.severity, "high");
  assert.equal(by("near")?.severity, "medium");
  assert.match(by("near")!.title, /85%/);
  assert.equal(by("pace")?.severity, "medium");
  assert.equal(by("fine"), undefined);
  assert.equal(alerts[0].severity, "high"); // most serious first
});

test("the warning threshold is yours to set", () => {
  const lines = named(buildLines([b("x", 100_00)], [], [exp("x", 60_00)], P, "2027-01-24"));
  assert.equal(buildAlerts({ lines, thresholdPct: 80, dueRules: [], deposits: [], goals: [], today: "2027-01-24", money, t: makeT(null) }).length, 0);
  assert.equal(buildAlerts({ lines, thresholdPct: 50, dueRules: [], deposits: [], goals: [], today: "2027-01-24", money, t: makeT(null) }).length, 1);
});

test("recurring items, deposits and goals", () => {
  const alerts = buildAlerts({
    lines: [], thresholdPct: 80, today: "2027-01-04", money, t: makeT(null),
    dueRules: [{ id: "r1", name: "Netflix" }],
    deposits: [{ name: "Soon", maturity_date: "2027-01-08" }, { name: "Late", maturity_date: "2027-01-01" }, { name: "Far", maturity_date: "2027-03-01" }],
    goals: [
      { id: "g1", name: "Trip", forecast: { remaining: 1, pct: 1, projectedDate: "2028-01-01", requiredPerMonth: 500_00, status: "behind" } },
      { id: "g2", name: "Ok", forecast: { remaining: 1, pct: 1, projectedDate: "2027-02-01", requiredPerMonth: 1, status: "on_track" } },
    ],
  });
  assert.deepEqual(alerts.map((a) => a.title), ["Late matured 3 days ago", "Soon matures in 4 days", "Netflix is due", "Trip is behind schedule"]);
  assert.match(alerts.at(-1)!.detail, /Rp500/);
});
