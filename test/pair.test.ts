import { test } from "node:test";
import assert from "node:assert/strict";
import { pairTransfers } from "../src/lib/import/pair.ts";
import { validatePayload, type WizardPayload } from "../src/lib/import/commit.ts";

const r = (key: string, section: string, date: string, amount: number, externalId?: string, accountId: string | null = section) =>
  ({ key, section, accountId, date, amount, externalId });

test("pairs by bank reference first", () => {
  const m = pairTransfers([
    r("a", "S1", "2026-11-04", 130000000, "REF1"),
    r("b", "S2", "2026-11-04", -130000000, "REF1"),
    r("c", "S2", "2026-11-04", -130000000, "REF2"),
  ]);
  assert.equal(m.get("a"), "b");
  assert.equal(m.has("c"), false);
});

test("pairs by amount and nearest date across sections", () => {
  const m = pairTransfers([
    r("bca", "BCA", "2026-11-28", -480900000),
    r("card", "CARD", "2026-11-28", 480900000),
    r("other", "CARD", "2026-11-20", 480900000),
  ]);
  assert.equal(m.get("bca"), "card");
});

test("does not pair beyond 3 days, within one section, or on the same account", () => {
  assert.equal(pairTransfers([r("a", "S1", "2026-11-01", 100), r("b", "S2", "2026-11-10", -100)]).size, 0);
  assert.equal(pairTransfers([r("a", "S1", "2026-11-01", 100), r("b", "S1", "2026-11-01", -100)]).size, 0);
  assert.equal(pairTransfers([r("a", "S1", "2026-11-01", 100, undefined, "acc"), r("b", "S2", "2026-11-01", -100, undefined, "acc")]).size, 0);
});

const base = (): WizardPayload => ({
  fileName: "f.pdf", bank: "bca", period: "2026-11",
  sections: [{
    key: "0", label: "Main", account: { id: "aaaaaaaa-0000-0000-0000-000000000001" }, opening: 1000, closing: 400, override: false,
    rows: [
      { key: "0:0", include: true, date: "2026-11-02", amount: -600, raw: "COFFEE", merchant: "Coffee", kind: "expense", categoryId: null },
    ],
  }],
});

test("validation accepts a reconciled payload", () => assert.equal(validatePayload(base()), null));

test("validation rejects totals that do not match unless overridden", () => {
  const p = base(); p.sections[0].closing = 999;
  assert.match(validatePayload(p)!, /does not match/);
  p.sections[0].override = true;
  assert.equal(validatePayload(p), null);
});

test("validation rejects a type that contradicts the sign, bad dates, and transfers without a counterpart", () => {
  let p = base(); p.sections[0].rows[0].kind = "income";
  assert.match(validatePayload(p)!, /marked income/);
  p = base(); p.sections[0].rows[0].date = "2026-13-45";
  assert.match(validatePayload(p)!, /Invalid date/);
  p = base(); p.sections[0].rows[0].kind = "transfer";
  assert.match(validatePayload(p)!, /other account/);
  p.sections[0].rows[0].counterpartAccountId = "aaaaaaaa-0000-0000-0000-000000000002";
  assert.equal(validatePayload(p), null);
});
