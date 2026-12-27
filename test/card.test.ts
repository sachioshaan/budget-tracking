import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCardPdf, CARD_A, CARD_B } from "./fixtures/card.ts";
import { pagesFromPdf } from "./helpers.ts";
import { isReconciled, parseStatement } from "../src/lib/import/index.ts";

test("Card: parses both cards and reconciles to the bill", async () => {
  const st = parseStatement(await pagesFromPdf(await buildCardPdf()))!;
  assert.equal(st.bank, "bca_card");
  assert.equal(st.period, "2026-12");
  assert.equal(st.accountRef, "12345678");
  assert.equal(st.sections.length, 2);
  assert.deepEqual(st.sections.map((s) => s.label), [CARD_A.title, CARD_B.title]);
  assert.deepEqual(st.sections.map((s) => s.accountRef), [CARD_A.card, CARD_B.card]);
  assert.equal(st.sections[0].rows.length, CARD_A.rows.length);
  assert.equal(st.sections[1].rows.length, CARD_B.rows.length);
  for (const s of st.sections) for (const c of s.checks) assert.ok(c.ok, `${s.label}: ${c.name} ${JSON.stringify(c)}`);
  for (const c of st.checks) assert.ok(c.ok, `${c.name} ${JSON.stringify(c)}`);
  assert.deepEqual(st.warnings, []);
  assert.ok(isReconciled(st));
});

test("Card: signs, dates, installments, foreign currency", async () => {
  const st = parseStatement(await pagesFromPdf(await buildCardPdf()))!;
  const [a, b] = st.sections;
  assert.equal(a.opening, -100000000); // debt is negative (hundredths)
  assert.equal(a.rows[0].amount, -8436000);
  assert.equal(a.rows[0].date, "2026-11-27");
  assert.equal(a.rows[0].postedDate, "2026-11-28");
  assert.equal(a.rows[1].date, "2026-12-01");
  assert.match(a.rows[1].description, /USD 22,20 X 18\.681,04/);
  assert.deepEqual(a.rows[2].installment, { n: 2, of: 3 });
  const pay = a.rows[3];
  assert.equal(pay.amount, 100000000);
  assert.equal(pay.kind, "transfer");
  assert.equal(b.rows.filter((r) => /SOGO/.test(r.description)).length, 2);
});

test("Card: a bill that does not add up is not reconciled", async () => {
  const st = parseStatement(await pagesFromPdf(await buildCardPdf(undefined, 1000)))!;
  assert.equal(isReconciled(st), false);
});

test("Unknown documents are not parsed", async () => {
  const { makePdf } = await import("./fixtures/make-pdf.ts");
  const pdf = await makePdf([{ texts: [{ x: 50, y: 50, text: "Some other document" }] }]);
  assert.equal(parseStatement(await pagesFromPdf(pdf)), null);
});
