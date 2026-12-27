import { test } from "node:test";
import assert from "node:assert/strict";
import { amountFor, appliesTo, buildLines, forecast, ruleAmount, type Budget, type Period } from "../src/lib/budget.ts";

const P: Period = { start: "2026-11-26", end: "2026-12-25", label: "December 2026" };
const rec = (over: Partial<Budget> = {}): Budget => ({ id: "b1", category_id: "c1", type: "recurring_fixed", amount: 100_000_00, starts_on: "2026-01-26", ends_on: null, ...over });

test("recurring budgets apply from their start until they end", () => {
  assert.ok(appliesTo(rec(), P));
  assert.ok(!appliesTo(rec({ starts_on: "2027-01-01" }), P));
  assert.ok(!appliesTo(rec({ ends_on: "2026-11-25" }), P));
  assert.ok(appliesTo(rec({ ends_on: "2026-11-26" }), P));
});

test("one-time budgets apply to periods their dates overlap", () => {
  const trip = rec({ type: "one_time", starts_on: "2026-12-20", ends_on: "2027-01-05" });
  assert.ok(appliesTo(trip, P));
  assert.ok(appliesTo(trip, { start: "2026-12-26", end: "2027-01-25", label: "" }));
  assert.ok(!appliesTo(trip, { start: "2027-01-26", end: "2027-02-25", label: "" }));
});

test("variable budgets use the period override, otherwise the template", () => {
  const b = rec({ type: "recurring_variable" });
  assert.equal(amountFor(b, P, []), 100_000_00);
  assert.equal(amountFor(b, P, [{ budget_id: "b1", period_start: "2026-11-26", amount: 150_000_00 }]), 150_000_00);
  assert.equal(amountFor(b, P, [{ budget_id: "b1", period_start: "2026-10-26", amount: 1 }]), 100_000_00);
  // overrides never apply to a fixed budget
  assert.equal(amountFor(rec(), P, [{ budget_id: "b1", period_start: "2026-11-26", amount: 1 }]), 100_000_00);
});

test("spending counts only expenses of that category inside the range", () => {
  const lines = buildLines([rec()], [], [
    { category_id: "c1", occurred_on: "2026-11-30", amount: -30_000_00 },
    { category_id: "c1", occurred_on: "2026-12-25", amount: -20_000_00 },
    { category_id: "c1", occurred_on: "2026-11-25", amount: -99_000_00 }, // previous period
    { category_id: "c2", occurred_on: "2026-12-01", amount: -50_000_00 }, // other category
  ], P, "2026-12-26");
  assert.equal(lines[0].spent, 50_000_00);
  assert.equal(lines[0].remaining, 50_000_00);
  assert.equal(Math.round(lines[0].pct), 50);
  assert.equal(lines[0].status, "ok");
});

test("a one-time budget counts spending over its own dates", () => {
  const trip = rec({ type: "one_time", starts_on: "2026-12-20", ends_on: "2027-01-05" });
  const lines = buildLines([trip], [], [
    { category_id: "c1", occurred_on: "2026-12-21", amount: -10_000_00 },
    { category_id: "c1", occurred_on: "2027-01-03", amount: -5_000_00 },
  ], P, "2026-12-26");
  assert.equal(lines[0].spent, 15_000_00);
});

test("forecast projects the pace so far and flags a budget heading over", () => {
  // 10 of 30 days gone, 40,000 spent -> 120,000 projected
  const f = forecast(40_000_00, "2026-12-01", "2026-12-30", "2026-12-10");
  assert.equal(f.elapsedDays, 10);
  assert.equal(f.projected, 120_000_00);
  const line = buildLines([rec()], [], [{ category_id: "c1", occurred_on: "2026-12-05", amount: -70_000_00 }], P, "2026-12-10")[0];
  assert.equal(line.status, "over_pace");
  assert.equal(forecast(5, "2026-12-01", "2026-12-30", "2026-12-30").projected, 5); // finished period
  assert.equal(forecast(5, "2026-12-01", "2026-12-30", "2026-11-01").projected, 5); // not started
});

test("distribution rules: fixed, percent (rounded down) and budget amounts", () => {
  const budget = () => 77_000_00;
  assert.equal(ruleAmount({ kind: "fixed", amount: 5_000_00, percent: null, budget_id: null }, 1_000_000_00, budget), 5_000_00);
  assert.equal(ruleAmount({ kind: "percent", amount: null, percent: 33.33, budget_id: null }, 1_000_001, budget), 333_300);
  assert.equal(ruleAmount({ kind: "budget", amount: null, percent: null, budget_id: "b1" }, 1, budget), 77_000_00);
});

import { planDistribution, type DistRule } from "../src/lib/budget.ts";

const rule = (o: Partial<DistRule>): DistRule => ({
  id: "r", name: "R", from_account_id: "main", to_account_id: "p", sort_order: 0,
  kind: "fixed", amount: 1_000_00, percent: null, budget_id: null, ...o,
});

test("distribution plan: totals, order, skipped rules and what is left", () => {
  const plan = planDistribution([
    rule({ id: "b", name: "Savings", kind: "percent", amount: null, percent: 20, sort_order: 2 }),
    rule({ id: "a", name: "Daily", kind: "budget", amount: null, budget_id: "bud", sort_order: 1 }),
    rule({ id: "c", name: "Other bank", from_account_id: "elsewhere" }),
    rule({ id: "d", name: "Empty", kind: "budget", amount: null, budget_id: null }),
  ], 10_000_000_00, "main", () => 3_000_000_00);
  assert.deepEqual(plan.items.map((i) => [i.rule.name, i.amount]), [["Daily", 3_000_000_00], ["Savings", 2_000_000_00]]);
  assert.equal(plan.total, 5_000_000_00);
  assert.equal(plan.left, 5_000_000_00);
  assert.deepEqual(plan.skipped.map((s) => s.rule.name).sort(), ["Empty", "Other bank"]);
});
