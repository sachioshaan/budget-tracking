import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBcaPdf, MAIN, POCKET } from "./fixtures/bca.ts";
import { pagesFromPdf } from "./helpers.ts";
import { isReconciled, parseStatement } from "../src/lib/import/index.ts";

test("BCA: parses sections, rows and reconciles", async () => {
  const pages = await pagesFromPdf(await buildBcaPdf());
  const st = parseStatement(pages)!;
  assert.equal(st.bank, "bca");
  assert.equal(st.period, "2026-11");
  assert.equal(st.owner, "TEST USER OWNER");
  assert.equal(st.sections.length, 2);

  const main = st.sections[0];
  assert.equal(main.accountRef, MAIN.accountNo);
  assert.equal(main.opening, MAIN.opening);
  assert.equal(main.rows.length, MAIN.entries.length);
  main.rows.forEach((r, i) => assert.equal(r.amount, MAIN.entries[i].amount, `row ${i}`));
  for (const s of st.sections) for (const c of s.checks) assert.ok(c.ok, `${s.label}: ${c.name} ${JSON.stringify(c)}`);
  assert.deepEqual(st.warnings, []);
  assert.ok(isReconciled(st));

  const pocket = st.sections[1];
  assert.equal(pocket.label, "GENERAL SAVING");
  assert.equal(pocket.accountRef, POCKET.accountNo);
  assert.equal(pocket.rows[0].amount, -300000000);
});

test("BCA: classification, merchants and dates", async () => {
  const st = parseStatement(await pagesFromPdf(await buildBcaPdf()))!;
  const rows = st.sections[0].rows;
  const by = (re: RegExp) => rows.find((r) => re.test(r.description))!;

  assert.equal(by(/Tepi Coffe/).merchant, "Tepi Coffe");
  assert.equal(by(/Tepi Coffe/).kind, "expense");
  assert.equal(by(/PINDAHKAN POKET/).kind, "transfer");
  assert.equal(by(/KARTU KREDIT/).kind, "transfer");
  assert.equal(by(/BI-FAST CR/).kind, "transfer");
  assert.equal(by(/BIAYA ADM/).categoryHint, "Fees & Tax");
  assert.equal(by(/BIAYA TXN/).kind, "expense");
  assert.equal(by(/^BUNGA/).kind, "income");
  assert.equal(by(/^BUNGA/).categoryHint, "Interest");
  assert.equal(by(/^PAJAK BUNGA/).categoryHint, "Fees & Tax");
  assert.equal(by(/ANGGELINA/).kind, "expense");

  // Booked on 04/11 for a transaction made on 03/11.
  const late = by(/OPTCG/);
  assert.equal(late.postedDate, "2026-11-04");
  assert.equal(late.date, "2026-11-03");
  assert.equal(by(/SPBU/).date, "2026-11-04");
});

test("BCA: a statement whose totals disagree is not reconciled", async () => {
  const st = parseStatement(await pagesFromPdf(await buildBcaPdf([MAIN], "NOVEMBER 2026", 100)))!;
  assert.equal(isReconciled(st), false);
  assert.ok(st.sections[0].checks.some((c) => !c.ok && /closing/.test(c.name)));
});

test("BCA: identical rows on the same day are both kept", async () => {
  const st = parseStatement(await pagesFromPdf(await buildBcaPdf()))!;
  const twins = st.sections[0].rows.filter((r) => /PARADISE F/.test(r.description));
  assert.equal(twins.length, 2);
});

test("BCA: January statement dates December items in the previous year", async () => {
  const sec = { ...MAIN, entries: [{ ...MAIN.entries[1], date: "31/12" }, { ...MAIN.entries[2], date: "02/01" }] };
  const st = parseStatement(await pagesFromPdf(await buildBcaPdf([sec], "JANUARY 2027")))!;
  assert.equal(st.sections[0].rows[0].postedDate, "2026-12-31");
  assert.equal(st.sections[0].rows[1].postedDate, "2027-01-02");
});
