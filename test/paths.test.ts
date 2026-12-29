import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanIds, safePath, withParam } from "../src/lib/paths.ts";

test("only paths inside the app are accepted as a place to go back to", () => {
  assert.equal(safePath("/transactions"), "/transactions");
  assert.equal(safePath("/transactions/new?type=entry"), "/transactions/new?type=entry");
  for (const bad of ["//evil.example", "https://evil.example", "/\\evil.example", "javascript:alert(1)", "transactions", "", null, undefined, "/a\nb", "/" + "x".repeat(300)]) {
    assert.equal(safePath(bad as string), null, String(bad));
  }
});

test("query parameters are added or replaced without breaking the path", () => {
  assert.equal(withParam("/transactions", "saved", "transaction"), "/transactions?saved=transaction");
  assert.equal(withParam("/transactions/new?type=entry", "error", "Bad & worse"), "/transactions/new?type=entry&error=Bad+%26+worse");
  assert.equal(withParam("/x?saved=1", "saved", "2"), "/x?saved=2");
});

test("bulk ids are checked before anything is deleted", () => {
  const a = "11111111-1111-1111-1111-111111111111", b = "22222222-2222-2222-2222-222222222222";
  assert.deepEqual(cleanIds([a, b, a]), [a, b]);
  assert.equal(cleanIds([]), null);
  assert.equal(cleanIds("x"), null);
  assert.equal(cleanIds([a, "not-an-id"]), null);
  assert.equal(cleanIds([a, 5])?.length, 1);
  assert.equal(cleanIds(Array.from({ length: 501 }, (_, i) => `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`)), null);
});
