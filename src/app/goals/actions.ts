"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { failFor, failTo, finishTo, text } from "@/lib/form";

type Fail = (message: string) => never;
const defaultFail: Fail = (m) => failTo("/goals", m);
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
  const target = parseAmount(text(form, "target_amount"));
  const saved = text(form, "saved_amount") ? parseAmount(text(form, "saved_amount")) : 0;
  const plan = text(form, "monthly_plan") ? parseAmount(text(form, "monthly_plan")) : null;
  const date = text(form, "target_date") || null;
  const account = text(form, "account_id") || null;
  if (!name) fail("Name is required");
  if (target === null || target <= 0) fail("Enter a target amount above zero");
  if (saved === null || saved < 0) fail("Saved amount cannot be negative");
  if (plan !== null && plan <= 0) fail("Monthly plan must be above zero");
  if (date && !DATE.test(date)) fail("Invalid target date");
  if (account && !UUID.test(account)) fail("Invalid account");
  return {
    name, target_amount: target!, saved_amount: saved ?? 0, monthly_plan: plan, target_date: date,
    account_id: account, notes: text(form, "notes") || null,
  };
}

export async function addGoal(form: FormData) {
  const fail = failFor(form, "/goals");
  const { supabase, hid } = await household();
  const { error } = await supabase.from("goals").insert({ household_id: hid, ...read(form, fail) });
  if (error) fail(error.message);
  revalidatePath("/goals");
  finishTo(form);
}

export async function updateGoal(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("goals")
    .update({ ...read(form), archived: form.get("archived") === "on" }).eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/goals");
}

export async function deleteGoal(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("goals").delete().eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/goals");
}
