"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { failFor, failTo, finishTo, text } from "@/lib/form";
import { firstIndexOnOrAfter, type Frequency } from "@/lib/recurring";
import { today } from "@/lib/period";

type Fail = (message: string) => never;
const defaultFail: Fail = (m) => failTo("/recurring", m);
const fail = defaultFail;
const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function household() {
  const supabase = await createClient();
  const { data } = await supabase.from("households").select("id").limit(1).single();
  if (!data) fail("No household found");
  return { supabase, hid: data!.id as string };
}

function read(form: FormData, fail: Fail = defaultFail) {
  const name = text(form, "name");
  const kind = text(form, "kind");
  const amount = parseAmount(text(form, "amount"));
  const account = text(form, "account_id");
  const to = text(form, "to_account_id");
  const frequency = text(form, "frequency") as Frequency;
  const every = Math.trunc(Number(text(form, "every") || 1));
  const start = text(form, "start_on");
  const ends = text(form, "ends_on") || null;
  if (!name) fail("Name is required");
  if (!["income", "expense", "transfer"].includes(kind)) fail("Choose a type");
  if (amount === null || amount <= 0) fail("Enter an amount above zero");
  if (!UUID.test(account)) fail("Choose an account");
  if (kind === "transfer" && (!UUID.test(to) || to === account)) fail("Choose two different accounts for a transfer");
  if (!["weekly", "monthly", "yearly"].includes(frequency)) fail("Choose how often it repeats");
  if (!(every >= 1 && every <= 52)) fail("Repeat interval must be between 1 and 52");
  if (!DATE.test(start)) fail("Choose the first date");
  if (ends && (!DATE.test(ends) || ends < start)) fail("The stop date must be after the first date");
  return {
    name, kind, amount: amount!, account_id: account,
    to_account_id: kind === "transfer" ? to : null,
    category_id: kind === "transfer" ? null : text(form, "category_id") || null,
    merchant: kind === "transfer" ? null : text(form, "merchant") || null,
    frequency, every, start_on: start, ends_on: ends,
    auto_post: form.get("auto_post") === "on",
  };
}

export async function addRecurring(form: FormData) {
  const fail = failFor(form, "/recurring");
  const { supabase, hid } = await household();
  const r = read(form, fail);
  // Never create entries for dates that have already passed.
  const next_index = firstIndexOnOrAfter(r.start_on, r.frequency, r.every, today());
  const { error } = await supabase.from("recurring_rules").insert({ household_id: hid, ...r, next_index });
  if (error) fail(error.message);
  revalidatePath("/recurring");
  finishTo(form);
}

export async function updateRecurring(form: FormData) {
  const { supabase } = await household();
  const id = text(form, "id");
  const r = read(form);
  const { data: old } = await supabase.from("recurring_rules").select("start_on,frequency,every,next_index").eq("id", id).single();
  if (!old) fail("Rule not found");
  const scheduleChanged = old!.start_on !== r.start_on || old!.frequency !== r.frequency || old!.every !== r.every;
  const next_index = scheduleChanged ? firstIndexOnOrAfter(r.start_on, r.frequency, r.every, today()) : old!.next_index;
  const { error } = await supabase.from("recurring_rules")
    .update({ ...r, next_index, active: form.get("active") === "on" }).eq("id", id);
  if (error) fail(error.message);
  revalidatePath("/recurring");
}

// Entries already created stay; they just stop being linked to the rule.
export async function deleteRecurring(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("recurring_rules").delete().eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/recurring");
}

export async function settleRecurring(form: FormData) {
  const { supabase } = await household();
  const action = text(form, "action");
  const { error } = await supabase.rpc("settle_recurring", { p_rule: text(form, "id"), p_action: action, p_today: today() });
  if (error) fail(error.message);
  revalidatePath("/", "layout");
}
