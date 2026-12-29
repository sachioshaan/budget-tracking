"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { failTo, text } from "@/lib/form";
import { cleanIds, safePath, withParam } from "@/lib/paths";
import { resolveAccountId } from "@/lib/accounts";

type Fail = (message: string) => never;
const defaultFail: Fail = (m) => failTo("/transactions", m);
const fail = defaultFail;

/** Errors go back to the page the form was on (so the type tab stays), else the list. */
const failFor = (form: FormData): Fail => {
  const back = safePath(text(form, "error_to")) ?? "/transactions";
  return (m) => failTo(back, m);
};

/** After saving: refresh the list and, when the form asked for it, go back with a "saved" note. */
function finish(form: FormData, saved: string) {
  revalidatePath("/transactions");
  const to = safePath(text(form, "return_to"));
  if (to) redirect(withParam(to, "saved", saved));
}
const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function context(fail: Fail = defaultFail) {
  const supabase = await createClient();
  const { data } = await supabase.from("households").select("id").limit(1).single();
  if (!data) fail("No household found");
  const { data: user } = await supabase.auth.getUser();
  return { supabase, hid: data!.id as string, uid: user.user?.id };
}

/** A category must match the transaction type (no income category on an expense). */
async function checkCategory(
  supabase: SupabaseClient, categoryId: string | null, kind: string, fail: (m: string) => never,
) {
  if (!categoryId) return;
  const { data } = await supabase.from("categories").select("kind").eq("id", categoryId).maybeSingle();
  if (!data) fail("Category not found");
  if (data!.kind !== kind) fail(`That category is for ${data!.kind}, not ${kind}`);
}

function readCommon(form: FormData, fail: Fail = defaultFail) {
  const date = text(form, "date");
  const amount = parseAmount(text(form, "amount"));
  if (!DATE.test(date)) fail("Choose a valid date");
  if (amount === null || amount === 0) fail("Enter an amount above zero");
  return { date, amount: Math.abs(amount!) };
}

/** Replace a transaction's tags with the comma-separated names in `raw`. */
async function setTags(supabase: SupabaseClient, hid: string, txnId: string, raw: string, fail: Fail = defaultFail) {
  const names = [...new Set(raw.split(",").map((t) => t.trim().replace(/^#/, "")).filter(Boolean))].slice(0, 20);
  await supabase.from("transaction_tags").delete().eq("transaction_id", txnId);
  if (!names.length) return;
  const { error: upErr } = await supabase
    .from("tags").upsert(names.map((name) => ({ household_id: hid, name })), { onConflict: "household_id,name", ignoreDuplicates: true });
  if (upErr) fail(upErr.message);
  const { data: tags } = await supabase.from("tags").select("id").eq("household_id", hid).in("name", names);
  const { error } = await supabase
    .from("transaction_tags").insert((tags ?? []).map((t) => ({ transaction_id: txnId, tag_id: t.id })));
  if (error) fail(error.message);
}

export async function addTransaction(form: FormData) {
  const fail = failFor(form);
  const { supabase, hid, uid } = await context(fail);
  const kind = text(form, "kind");
  if (kind !== "income" && kind !== "expense") fail("Choose income or expense");
  const { date, amount } = readCommon(form, fail);
  const categoryId = text(form, "category_id") || null;
  await checkCategory(supabase, categoryId, kind, fail);
  const account_id = await resolveAccountId(supabase, hid, uid, form, "account_id", fail);

  const { data, error } = await supabase.from("transactions").insert({
    household_id: hid, account_id, occurred_on: date, kind,
    amount: kind === "expense" ? -amount : amount,
    category_id: categoryId,
    merchant: text(form, "merchant") || null,
    notes: text(form, "notes") || null,
    created_by: uid,
  }).select("id").single();
  if (error || !data) fail(error?.message ?? "Could not save");
  await setTags(supabase, hid, data!.id, text(form, "tags"), fail);
  finish(form, "transaction");
}

export async function addTransfer(form: FormData) {
  const fail = failFor(form);
  const { supabase, hid, uid } = await context(fail);
  const { date, amount } = readCommon(form, fail);
  const from = await resolveAccountId(supabase, hid, uid, form, "from_id", fail);
  const to = await resolveAccountId(supabase, hid, uid, form, "to_id", fail);
  if (from === to) fail("Choose two different accounts");

  const { error } = await supabase.rpc("create_transfer", {
    p_from: from, p_to: to, p_date: date, p_amount: amount, p_notes: text(form, "notes") || null,
  });
  if (error) fail(error.message);

  // A transfer fee is a real expense, so it is recorded separately from the transfer.
  const fee = text(form, "fee") ? parseAmount(text(form, "fee")) : null;
  if (fee) {
    const { data: cat } = await supabase
      .from("categories").select("id").eq("household_id", hid).eq("kind", "expense")
      .eq("name", "Fees & Tax").eq("archived", false).maybeSingle();
    const { error: feeErr } = await supabase.from("transactions").insert({
      household_id: hid, account_id: from, occurred_on: date, kind: "expense",
      amount: -Math.abs(fee), category_id: cat?.id ?? null, merchant: "Transfer fee", created_by: uid,
    });
    if (feeErr) fail(feeErr.message);
  }
  finish(form, "transfer");
}

export async function updateTransaction(form: FormData) {
  const { supabase, hid, uid } = await context();
  const id = text(form, "id");
  const back = `/transactions/${id}`;
  const { date, amount } = readCommon(form);

  const { data: row } = await supabase
    .from("transactions").select("kind,transfer_id").eq("id", id).single();
  if (!row) failTo("/transactions", "Transaction not found");

  if (row!.kind === "transfer") {
    const notes = text(form, "notes") || null;
    const base = supabase.from("transactions");
    const out = await base.update({ occurred_on: date, notes, amount: -amount })
      .eq("transfer_id", row!.transfer_id).lt("amount", 0);
    const inn = await supabase.from("transactions").update({ occurred_on: date, notes, amount })
      .eq("transfer_id", row!.transfer_id).gt("amount", 0);
    if (out.error || inn.error) failTo(back, (out.error ?? inn.error)!.message);
  } else {
    const kind = text(form, "kind");
    if (kind !== "income" && kind !== "expense") failTo(back, "Choose income or expense");
    const failBack = (m: string): never => failTo(back, m);
    const categoryId = text(form, "category_id") || null;
    await checkCategory(supabase, categoryId, kind, failBack);
    const accountId = await resolveAccountId(supabase, hid, uid, form, "account_id", failBack);
    const { error } = await supabase.from("transactions").update({
      kind, occurred_on: date, amount: kind === "expense" ? -amount : amount,
      account_id: accountId,
      category_id: categoryId,
      merchant: text(form, "merchant") || null,
      notes: text(form, "notes") || null,
      needs_review: false,
    }).eq("id", id);
    if (error) failTo(back, error.message);
    await setTags(supabase, hid, id, text(form, "tags"));
    const merchant = text(form, "merchant");
    if (form.get("remember_rule") === "on" && categoryId && merchant.length >= 2) {
      const { error: ruleErr } = await supabase.from("category_rules")
        .upsert({ household_id: hid, pattern: merchant.slice(0, 80), category_id: categoryId }, { onConflict: "household_id,pattern_key" });
      if (ruleErr) failTo(back, ruleErr.message);
    }
  }
  revalidatePath("/transactions");
  redirect("/transactions");
}

// Deleting one leg of a transfer also deletes the other (database trigger).
export async function deleteTransaction(form: FormData) {
  const { supabase } = await context();
  const { error } = await supabase.from("transactions").delete().eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/transactions");
  redirect("/transactions");
}

export type BulkDeleteResult = { ok: true; count: number } | { ok: false; error: string };

/**
 * Deletes the chosen transactions. Deleting one side of a transfer removes the other side too
 * (a database trigger), so balances never drift. Called directly from the list.
 */
export async function deleteTransactions(ids: string[]): Promise<BulkDeleteResult> {
  const clean = cleanIds(ids);
  if (!clean) return { ok: false, error: "Choose between 1 and 500 transactions." };
  try {
    const supabase = await createClient();
    let count = 0;
    for (let i = 0; i < clean.length; i += 100) {
      const { data, error } = await supabase.from("transactions").delete().in("id", clean.slice(i, i + 100)).select("id");
      if (error) return { ok: false, error: error.message };
      count += data?.length ?? 0;
    }
    revalidatePath("/", "layout");
    return { ok: true, count };
  } catch {
    return { ok: false, error: "Could not reach the server" };
  }
}
