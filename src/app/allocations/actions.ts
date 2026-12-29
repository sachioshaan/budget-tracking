"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { failFor, failTo, finishTo, text } from "@/lib/form";
import { amountFor, planDistribution, type Budget, type DistRule, type Override } from "@/lib/budget";
import { budgetPeriod } from "@/lib/period";

type Fail = (message: string) => never;
const defaultFail: Fail = (m) => failTo("/allocations", m);
const fail = defaultFail;
const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function household() {
  const supabase = await createClient();
  const { data } = await supabase.from("households").select("id,month_start_day").limit(1).single();
  if (!data) fail("No household found");
  return { supabase, hid: data!.id as string, startDay: data!.month_start_day as number };
}

function readRule(form: FormData, fail: Fail = defaultFail) {
  const name = text(form, "name");
  const from = text(form, "from_account_id");
  const to = text(form, "to_account_id");
  const kind = text(form, "kind");
  const amount = text(form, "amount") ? parseAmount(text(form, "amount")) : null;
  const percent = text(form, "percent") ? Number(text(form, "percent").replace(",", ".")) : null;
  const budget = text(form, "budget_id") || null;
  if (!name) fail("Name is required");
  if (!UUID.test(from) || !UUID.test(to)) fail("Choose both accounts");
  if (from === to) fail("Choose two different accounts");
  if (kind === "fixed" && (amount === null || amount <= 0)) fail("Enter a fixed amount above zero");
  if (kind === "percent" && (percent === null || !(percent > 0 && percent <= 100))) fail("Percent must be above 0 and at most 100");
  if (kind === "budget" && !budget) fail("Choose which budget this rule funds");
  if (!["fixed", "percent", "budget"].includes(kind)) fail("Choose how the amount is worked out");
  return {
    name, from_account_id: from, to_account_id: to, kind,
    amount: kind === "fixed" ? amount : null,
    percent: kind === "percent" ? percent : null,
    budget_id: kind === "budget" ? budget : null,
    sort_order: Math.trunc(Number(text(form, "sort_order") || 0)) || 0,
  };
}

export async function addRule(form: FormData) {
  const fail = failFor(form, "/allocations");
  const { supabase, hid } = await household();
  const { error } = await supabase.from("allocation_rules").insert({ household_id: hid, ...readRule(form, fail) });
  if (error) fail(error.message);
  revalidatePath("/allocations");
  finishTo(form);
}

export async function updateRule(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("allocation_rules").update(readRule(form)).eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/allocations");
}

export async function deleteRule(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("allocation_rules").delete().eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/allocations");
}

/** Forgetting a run lets the same income be distributed again. It does not delete the transfers. */
export async function forgetRun(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("allocation_runs").delete().eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/allocations");
}

// The plan is recomputed here from the saved rules, never taken from the browser.
export async function runDistribution(form: FormData) {
  const { supabase, hid, startDay } = await household();
  const incomeId = text(form, "income");
  let amount: number | null = null;
  let incomeAccount: string | null = null;
  let date = text(form, "date");

  if (UUID.test(incomeId)) {
    const { data: tx } = await supabase.from("transactions")
      .select("amount,account_id,occurred_on,kind").eq("id", incomeId).maybeSingle();
    if (!tx || tx.kind !== "income") fail("That income was not found");
    amount = Number(tx!.amount); incomeAccount = tx!.account_id; date = date || tx!.occurred_on;
  } else {
    amount = parseAmount(text(form, "amount"));
  }
  if (amount === null || amount <= 0) fail("Enter the income amount");
  if (!DATE.test(date)) fail("Choose a date");

  const [{ data: rules }, { data: budgets }, { data: overrides }] = await Promise.all([
    supabase.from("allocation_rules").select("id,name,from_account_id,to_account_id,kind,amount,percent,budget_id,sort_order"),
    supabase.from("budgets").select("id,category_id,type,amount,starts_on,ends_on"),
    supabase.from("budget_overrides").select("budget_id,period_start,amount"),
  ]);
  const period = budgetPeriod(date, startDay);
  const byId = new Map(((budgets ?? []) as Budget[]).map((b) => [b.id, { ...b, amount: Number(b.amount) }]));
  const ovr = ((overrides ?? []) as Override[]).map((o) => ({ ...o, amount: Number(o.amount) }));
  const plan = planDistribution(
    ((rules ?? []) as DistRule[]).map((r) => ({ ...r, amount: r.amount === null ? null : Number(r.amount), percent: r.percent === null ? null : Number(r.percent) })),
    amount!, incomeAccount,
    (id) => { const b = byId.get(id); return b ? amountFor(b, period, ovr) : 0; },
  );
  if (plan.items.length === 0) fail("No rules apply to this income. Add a rule that starts from the account it landed in.");

  const { data, error } = await supabase.rpc("run_allocation", {
    p_household: hid,
    p_income: UUID.test(incomeId) ? incomeId : null,
    p_date: date,
    p_amount: amount,
    p_items: plan.items.map((i) => ({ from: i.rule.from_account_id, to: i.rule.to_account_id, amount: i.amount, note: `Allocation: ${i.rule.name}` })),
  });
  if (error) fail(error.message);
  revalidatePath("/", "layout");
  const r = data as { transfers: number; total: number };
  redirect(`/allocations?ok=${encodeURIComponent(`Created ${r.transfers} transfer(s) totalling ${r.total / 100}.`)}`);
}
