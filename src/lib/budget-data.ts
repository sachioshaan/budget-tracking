import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./fetch-all.ts";
import { appliesTo, buildLines, spendRange, type Budget, type BudgetLine, type Expense, type Override, type Period } from "./budget.ts";

export type BudgetView = {
  lines: (BudgetLine & { categoryName: string })[];
  budgeted: number;
  spent: number;
  unbudgeted: number;
  expensesInPeriod: number;
  overrides: Override[];
};

/** Loads every budget that applies to `period` with its spending, forecast and status. */
export async function loadBudgetView(
  supabase: SupabaseClient, period: Period, today: string,
): Promise<BudgetView> {
  const [{ data: budgetRows }, { data: overrideRows }, { data: cats }] = await Promise.all([
    supabase.from("budgets").select("id,category_id,type,amount,starts_on,ends_on"),
    supabase.from("budget_overrides").select("budget_id,period_start,amount"),
    supabase.from("categories").select("id,name"),
  ]);
  const budgets = ((budgetRows ?? []) as Budget[]).map((b) => ({ ...b, amount: Number(b.amount) }));
  const overrides = ((overrideRows ?? []) as Override[]).map((o) => ({ ...o, amount: Number(o.amount) }));
  const name = new Map((cats ?? []).map((c) => [c.id as string, c.name as string]));

  const applicable = budgets.filter((b) => appliesTo(b, period));
  let from = period.start, to = period.end;
  for (const b of applicable) {
    const r = spendRange(b, period);
    if (r.from < from) from = r.from;
    if (r.to > to) to = r.to;
  }
  const tx = await fetchAll<Expense>((a, b) =>
    supabase.from("transactions").select("category_id,occurred_on,amount")
      .eq("kind", "expense").gte("occurred_on", from).lte("occurred_on", to)
      .order("occurred_on").order("id").range(a, b));
  const expenses = tx.map((e) => ({ ...e, amount: Number(e.amount) }));

  const lines = buildLines(budgets, overrides, expenses, period, today)
    .map((l) => ({ ...l, categoryName: name.get(l.budget.category_id) ?? "Unknown" }))
    .sort((a, b) => b.pct - a.pct);
  const covered = new Set(lines.map((l) => l.budget.category_id));
  const inPeriod = expenses.filter((e) => e.occurred_on >= period.start && e.occurred_on <= period.end);
  return {
    lines,
    budgeted: lines.reduce((s, l) => s + l.amount, 0),
    spent: lines.reduce((s, l) => s + l.spent, 0),
    unbudgeted: inPeriod.filter((e) => !e.category_id || !covered.has(e.category_id)).reduce((s, e) => s - e.amount, 0),
    expensesInPeriod: inPeriod.reduce((s, e) => s - e.amount, 0),
    overrides,
  };
}
