import { test } from "node:test";
import assert from "node:assert/strict";
import { localizeMonths, makeT, plural, resolveLocale } from "../src/lib/i18n/core.ts";

const t = makeT({
  "Transactions": "Transaksi",
  "{n} days left": "Sisa {n} hari",
  "\"{name}\" already exists": "\"{name}\" sudah ada",
  "Delete {name}? Entries stay.": "Hapus {name}? Catatan tetap ada.",
  "1 item": "1 item", "{n} items": "{n} item",
});

test("known keys translate, unknown ones fall back to English", () => {
  assert.equal(t("Transactions"), "Transaksi");
  assert.equal(t("Never translated"), "Never translated");
});

test("placeholders are filled, in either language", () => {
  assert.equal(t("{n} days left", { n: 5 }), "Sisa 5 hari");
  assert.equal(makeT(null)("{n} days left", { n: 5 }), "5 days left");
  assert.equal(t("Delete {name}? Entries stay.", { name: "Rent" }), "Hapus Rent? Catatan tetap ada.");
});

test("sentences built at run time still translate through their template", () => {
  assert.equal(t('"Kopi" already exists'), '"Kopi" sudah ada');
  assert.equal(t("Delete Gaji bulanan? Entries stay."), "Hapus Gaji bulanan? Catatan tetap ada.");
});

test("plural helper picks the form", () => {
  assert.equal(plural(t, 1, "1 item", "{n} items"), "1 item");
  assert.equal(plural(t, 3, "1 item", "{n} items"), "3 item");
  assert.equal(plural(makeT(null), 3, "1 item", "{n} items"), "3 items");
});

test("locale: cookie first, then the browser language", () => {
  assert.equal(resolveLocale("id", "en-US"), "id");
  assert.equal(resolveLocale("en", "id-ID"), "en");
  assert.equal(resolveLocale(undefined, "id-ID,id;q=0.9,en;q=0.8"), "id");
  assert.equal(resolveLocale(undefined, "en-US,en;q=0.9"), "en");
  assert.equal(resolveLocale("fr", null), "en");
});

test("month names follow the language", () => {
  assert.equal(localizeMonths("December 2026", "id"), "Desember 2026");
  assert.equal(localizeMonths("May 2027", "id"), "Mei 2027");
  assert.equal(localizeMonths("December 2026", "en"), "December 2026");
});
