import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMoneyToken, parseQuickAdd } from "../src/lib/quick-add.ts";
import { categoryFor } from "../src/lib/categorize.ts";

const ctx = {
  today: "2026-12-27",
  accounts: [
    { id: "bca", label: "BCA - Main" }, { id: "gs", label: "BCA - General Saving" },
    { id: "krom", label: "Krom Savings" }, { id: "gopay", label: "GoPay" },
  ],
};

test("money tokens in Indonesian and English shorthand", () => {
  const v = (s: string) => parseMoneyToken(s)?.amount;
  assert.equal(v("25rb"), 2_500_000);
  assert.equal(v("25ribu"), 2_500_000);
  assert.equal(v("4.5k"), 450_000);
  assert.equal(v("1,5jt"), 150_000_000);
  assert.equal(v("8jt"), 800_000_000);
  assert.equal(v("Rp25.000"), 2_500_000);
  assert.equal(v("25,000"), 2_500_000);
  assert.equal(v("25000"), 2_500_000);
  assert.equal(v("1.234.567"), 123_456_700);
  assert.equal(v("kopi"), undefined);
  assert.equal(v("1.5.5k"), undefined);
});

test("quick add: Indonesian lines", () => {
  const a = parseQuickAdd("kopi 25rb kemarin", ctx);
  assert.deepEqual([a.kind, a.amount, a.date, a.merchant], ["expense", 2_500_000, "2026-12-26", "Kopi"]);
  const b = parseQuickAdd("gaji 8jt", ctx);
  assert.deepEqual([b.kind, b.amount, b.merchant], ["income", 800_000_000, "Gaji"]);
  const c = parseQuickAdd("makan siang 45.000 bca", ctx);
  assert.deepEqual([c.amount, c.accountId, c.merchant], [4_500_000, "bca", "Makan siang"]);
  assert.equal(parseQuickAdd("kopi 25rb bca general", ctx).accountId, "gs");
  assert.equal(parseQuickAdd("kopi 25rb bca", ctx).accountId, "bca");
  const d = parseQuickAdd("bensin 150rb 2 hari lalu", ctx);
  assert.deepEqual([d.amount, d.date, d.merchant], [15_000_000, "2026-12-25", "Bensin"]);
});

test("quick add: English lines, tags, accounts and explicit dates", () => {
  const a = parseQuickAdd("coffee 4.5k yesterday gopay #work #treat", ctx);
  assert.deepEqual([a.amount, a.date, a.accountId, a.tags, a.merchant], [450_000, "2026-12-26", "gopay", ["work", "treat"], "Coffee"]);
  const b = parseQuickAdd("+ salary Rp12.500.000 27/12", ctx);
  assert.deepEqual([b.kind, b.amount, b.date], ["income", 1_250_000_000, "2026-12-27"]);
  const c = parseQuickAdd("dinner 250rb 5 des", ctx);
  assert.deepEqual([c.amount, c.date], [25_000_000, "2026-12-05"]);
  // a day later than today in the same year means last year
  assert.equal(parseQuickAdd("old 10rb 28/12", ctx).date, "2025-12-28");
  assert.equal(parseQuickAdd("bad 10rb 31/02", ctx).date, "2026-12-27");
});

test("quick add: no amount is reported, quantities are not mistaken for money", () => {
  assert.equal(parseQuickAdd("beli kopi", ctx).amount, null);
  const q = parseQuickAdd("2 kopi 50rb", ctx);
  assert.equal(q.amount, 5_000_000);
  assert.equal(q.merchant, "2 kopi");
});

test("category rules: priority, specificity, kind and inactive rules", () => {
  const cats = [{ id: "dining", kind: "expense" }, { id: "fuel", kind: "expense" }, { id: "salary", kind: "income" }];
  const rules = [
    { id: "1", pattern: "kopi", category_id: "dining", priority: 0, active: true },
    { id: "2", pattern: "kopi kenangan", category_id: "fuel", priority: 0, active: true },
    { id: "3", pattern: "spbu", category_id: "fuel", priority: 0, active: false },
    { id: "4", pattern: "gaji", category_id: "salary", priority: 0, active: true },
  ];
  assert.equal(categoryFor(rules, cats, "QR 002 00000.00Kopi Kenangan", "expense"), "fuel"); // longer pattern wins
  assert.equal(categoryFor(rules, cats, "Ngopi kopi", "expense"), "dining");
  assert.equal(categoryFor(rules, cats, "SPBU 34", "expense"), null); // inactive
  assert.equal(categoryFor(rules, cats, "gaji november", "expense"), null); // income category on an expense
  assert.equal(categoryFor(rules, cats, "GAJI november", "income"), "salary");
  rules[0].priority = 5;
  assert.equal(categoryFor(rules, cats, "kopi kenangan", "expense"), "dining"); // priority beats length
});
