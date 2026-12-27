import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchAll } from "../src/lib/fetch-all.ts";

const rows = Array.from({ length: 2500 }, (_, i) => ({ i }));
const server = (from: number, to: number) => Promise.resolve({ data: rows.slice(from, to + 1), error: null });

test("fetchAll reads every page, not just the first 1000 rows", async () => {
  const got = await fetchAll<{ i: number }>(server);
  assert.equal(got.length, 2500);
  assert.equal(got[2499].i, 2499);
});

test("fetchAll stops on an exact multiple and surfaces errors", async () => {
  const exact = Array.from({ length: 2000 }, (_, i) => i);
  assert.equal((await fetchAll<number>((a, b) => Promise.resolve({ data: exact.slice(a, b + 1), error: null }))).length, 2000);
  await assert.rejects(fetchAll(() => Promise.resolve({ data: null, error: { message: "boom" } })), /boom/);
});
