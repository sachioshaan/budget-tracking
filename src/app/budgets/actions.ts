"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { failFor, failTo, finishTo, text } from "@/lib/form";

type Fail = (message: string) => never;
const defaultFail: Fail = (m) => failTo("/budgets", m);
const fail = defaultFail;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = ["recurring_fixed", "recurring_variable", "one_time"];

async function household() {
  const supabase = await createClient();
  const { data } = await supabase.from("households").select("id").limit(1).single();
  if (!data) fail("No household found");
  return { supabase, hid: data!.id as string };
}

function read(form: FormData, fail: Fail = defaultFail) {
  const type = text(form, "type");
  const amount = parseAmount(text(form, "amount"));
  const starts = text(form, "starts_on");
  const ends = text(form, "ends_on") || null;
  if (!TYPES.includes(type)) fail("Choose a budget type");
  if (amount === null || amount <= 0) fail("Enter an amount above zero");
  if (!DATE.test(starts)) fail("Choose a start date");
  if (ends && !DATE.test(ends)) fail("Invalid end date");
  if (type === "one_time" && !ends) fail("A one-time budget needs an end date");
  if (ends && ends < starts) fail("The end date must be after the start date");
  return { type, amount: amount!, starts_on: starts, ends_on: ends, notes: text(form, "notes") || null };
}

async function checkCategory(supabase: Awaited<ReturnType<typeof createClient>>, id: string, fail: Fail = defaultFail) {
  const { data } = await supabase.from("categories").select("kind").eq("id", id).maybeSingle();
  if (!data) fail("Choose a category");
  if (data!.kind !== "expense") fail("Budgets are for expense categories");
}

const dupMessage = "This category already has an open-ended recurring budget. Edit it, or give it an end date first.";

export async function addBudget(form: FormData) {
  const fail = failFor(form, "/budgets");
  const { supabase, hid } = await household();
  const category_id = text(form, "category_id");
  await checkCategory(supabase, category_id, fail);
  const { error } = await supabase.from("budgets").insert({ household_id: hid, category_id, ...read(form, fail) });
  if (error) fail(error.code === "23505" ? dupMessage : error.message);
  revalidatePath("/budgets");
  finishTo(form);
}

export async function updateBudget(form: FormData) {
  const { supabase } = await household();
  const category_id = text(form, "category_id");
  await checkCategory(supabase, category_id);
  const { error } = await supabase.from("budgets").update({ category_id, ...read(form) }).eq("id", text(form, "id"));
  if (error) fail(error.code === "23505" ? dupMessage : error.message);
  revalidatePath("/budgets");
}

export async function deleteBudget(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("budgets").delete().eq("id", text(form, "id"));
  if (error) fail(error.code === "23503" ? "A distribution rule uses this budget. Change or delete that rule first." : error.message);
  revalidatePath("/budgets");
}

export async function setOverride(form: FormData) {
  const { supabase } = await household();
  const amount = parseAmount(text(form, "amount"));
  const period_start = text(form, "period_start");
  if (amount === null || amount <= 0) fail("Enter an amount above zero");
  if (!DATE.test(period_start)) fail("Invalid period");
  const { error } = await supabase.from("budget_overrides")
    .upsert({ budget_id: text(form, "budget_id"), period_start, amount: amount! });
  if (error) fail(error.message);
  revalidatePath("/budgets");
}

export async function clearOverride(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("budget_overrides").delete()
    .eq("budget_id", text(form, "budget_id")).eq("period_start", text(form, "period_start"));
  if (error) fail(error.message);
  revalidatePath("/budgets");
}
