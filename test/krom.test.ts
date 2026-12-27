import { test } from "node:test";
import assert from "node:assert/strict";
import { buildKromPdf, TABUNGAN, UTAMA } from "./fixtures/krom.ts";
import { pagesFromPdf } from "./helpers.ts";
import { isReconciled, parseStatement } from "../src/lib/import/index.ts";

test("Krom: parses pockets across pages and reconciles", async () => {
  const st = parseStatement(await pagesFromPdf(await buildKromPdf()))!;
  assert.equal(st.bank, "krom");
  assert.equal(st.period, "2026-11");
  assert.equal(st.owner, "Test User Owner");
  assert.deepEqual(st.sections.map((s) => s.label), ["Tabungan Utama", "Tabungan"]);
  assert.equal(st.sections[0].accountRef, UTAMA.accountNo);
  assert.equal(st.sections[0].rows.length, UTAMA.rows.length);
  assert.equal(st.sections[1].rows.length, TABUNGAN.rows.length); // includes rows after the page break
  st.sections[0].rows.forEach((r, i) => assert.equal(r.amount, UTAMA.rows[i].amount, `utama ${i}`));
  st.sections[1].rows.forEach((r, i) => assert.equal(r.amount, TABUNGAN.rows[i].amount, `tabungan ${i}`));
  for (const s of st.sections) for (const c of s.checks) assert.ok(c.ok, `${s.label}: ${c.name} ${JSON.stringify(c)}`);
  assert.deepEqual(st.warnings, []);
  assert.ok(isReconciled(st));
});

test("Krom: references, notes, dates and fractional rupiah", async () => {
  const st = parseStatement(await pagesFromPdf(await buildKromPdf()))!;
  const [u, t] = st.sections;
  assert.equal(u.rows[0].amount, 142218);
  assert.equal(u.rows[0].externalId, "40007BF0000000000001");
  assert.equal(u.rows[0].date, "2026-11-04");
  assert.ok(!/Interest|Tax/.test(u.rows[0].description), "breakdown lines are not part of the description");
  assert.equal(u.rows[3].externalId, "ec807B1793355196");
  const dp = t.rows.find((r) => /Kreasi Sudut/.test(r.merchant))!;
  assert.match(dp.description, /DP RSVP 20Dec26 1900/);
  assert.equal(dp.externalId, "c0707B1796013851");
});

test("Krom: classification", async () => {
  const st = parseStatement(await pagesFromPdf(await buildKromPdf()))!;
  const [u, t] = st.sections;
  assert.equal(u.rows[1].kind, "transfer"); // pocket move
  assert.equal(u.rows[3].kind, "transfer"); // out to own BCA account
  assert.equal(u.rows[4].kind, "transfer"); // in from own BCA account
  assert.equal(u.rows[5].kind, "income");
  assert.equal(u.rows[5].categoryHint, "Interest");
  assert.equal(u.rows[6].categoryHint, "Fees & Tax");
  assert.equal(u.rows[7].kind, "expense");
  assert.equal(t.rows[0].kind, "expense");
  assert.equal(t.rows[2].kind, "income"); // refund
  assert.equal(t.rows[3].kind, "expense"); // transfer to someone else
  assert.equal(t.rows[4].categoryHint, "Cashback");
});

test("Krom: payment and refund sharing a reference stay separate rows", async () => {
  const st = parseStatement(await pagesFromPdf(await buildKromPdf()))!;
  const same = st.sections[1].rows.filter((r) => r.externalId === "QRIS07BF17956157888993");
  assert.deepEqual(same.map((r) => r.amount), [-15168800, 15168800]);
});

test("Krom: totals that disagree are not reconciled", async () => {
  const st = parseStatement(await pagesFromPdf(await buildKromPdf(undefined, 100)))!;
  assert.equal(isReconciled(st), false);
});
