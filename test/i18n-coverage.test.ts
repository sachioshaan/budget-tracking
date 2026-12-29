import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ID } from "../src/lib/i18n/messages-id.ts";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

test("every text the code translates has an Indonesian entry", () => {
  const missing: string[] = [];
  for (const f of files("src")) {
    if (f.includes("/i18n/")) continue;
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/\b(?:tr|t)\(\s*"((?:[^"\\]|\\.)*)"/g)) {
      const key = m[1].replace(/\\"/g, '"');
      if (!(key in ID)) missing.push(`${f}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("a translation never uses a placeholder its English text does not have", () => {
  const bad = Object.entries(ID).filter(([k, v]) => {
    const allowed = new Set(placeholders(k));
    if (/\{ordinal\}/.test(k)) allowed.add("day"); // English says "26th", Indonesian says "26"
    return placeholders(v).some((p) => !allowed.has(p));
  });
  assert.deepEqual(bad, []);
});

test("every translation keeps the same placeholders as the English text", () => {
  const bad = Object.entries(ID).filter(([k, v]) => {
    if (/\{ordinal\}/.test(k)) return false;
    const a = new Set(placeholders(k)), b = new Set(placeholders(v));
    return [...a].some((p) => !b.has(p));
  });
  assert.deepEqual(bad, []);
});
