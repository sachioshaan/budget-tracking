// Budget rules, kept free of framework code so they can be tested directly.

export type BudgetType = "recurring_fixed" | "recurring_variable" | "one_time";

export type Budget = {
  id: string;
  category_id: string;
  type: BudgetType;
  /** Template amount in hundredths. */
  amount: number;
  starts_on: string;
  ends_on: string | null;
};
export type Override = { budget_id: string; period_start: string; amount: number };
export type Period = { start: string; end: string; label: string };
export type Expense = { category_id: string | null; occurred_on: string; amount: number };

const DAY = 86_400_000;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** Does this budget cover the given budget period? */
export function appliesTo(b: Budget, p: Period): boolean {
  if (b.type === "one_time") return !!b.ends_on && b.starts_on <= p.end && b.ends_on >= p.start;
  return b.starts_on <= p.end && (b.ends_on === null || b.ends_on >= p.start);
}

/** The amount for a period: a variable budget can be overridden for that period. */
export function amountFor(b: Budget, p: Period, overrides: Override[]): number {
  if (b.type !== "recurring_variable") return b.amount;
  return overrides.find((o) => o.budget_id === b.id && o.period_start === p.start)?.amount ?? b.amount;
}

/** Dates whose spending counts against the budget: the period, or the one-time budget's own range. */
export function spendRange(b: Budget, p: Period): { from: string; to: string } {
  return b.type === "one_time" ? { from: b.starts_on, to: b.ends_on! } : { from: p.start, to: p.end };
}

export function spentIn(expenses: Expense[], categoryId: string, from: string, to: string): number {
  let total = 0;
  for (const e of expenses) {
    if (e.category_id === categoryId && e.occurred_on >= from && e.occurred_on <= to) total += -e.amount;
  }
  return total;
}

export type Forecast = { projected: number; elapsedDays: number; totalDays: number; daysLeft: number };

/** Straight-line projection of the spending at the end of the range, from the pace so far. */
export function forecast(spent: number, from: string, to: string, today: string): Forecast {
  const totalDays = days(from, to) + 1;
  if (today < from) return { projected: spent, elapsedDays: 0, totalDays, daysLeft: totalDays };
  if (today >= to) return { projected: spent, elapsedDays: totalDays, totalDays, daysLeft: 0 };
  const elapsedDays = days(from, today) + 1;
  return { projected: Math.round((spent * totalDays) / elapsedDays), elapsedDays, totalDays, daysLeft: totalDays - elapsedDays };
}

export type BudgetLine = {
  budget: Budget;
  amount: number;
  from: string;
  to: string;
  spent: number;
  remaining: number;
  pct: number;
  forecast: Forecast;
  status: "over" | "over_pace" | "ok";
};

export function buildLines(
  budgets: Budget[], overrides: Override[], expenses: Expense[], period: Period, today: string,
): BudgetLine[] {
  return budgets
    .filter((b) => appliesTo(b, period))
    .map((budget) => {
      const amount = amountFor(budget, period, overrides);
      const { from, to } = spendRange(budget, period);
      const spent = spentIn(expenses, budget.category_id, from, to);
      const fc = forecast(spent, from, to, today);
      const status = spent > amount ? "over" : fc.projected > amount ? "over_pace" : "ok";
      return { budget, amount, from, to, spent, remaining: amount - spent, pct: amount ? (spent / amount) * 100 : 0, forecast: fc, status } as BudgetLine;
    });
}

export type Rule = {
  kind: "fixed" | "percent" | "budget";
  amount: number | null;
  percent: number | null;
  budget_id: string | null;
};

/** Amount a distribution rule moves for an income of `income` (hundredths). */
export function ruleAmount(rule: Rule, income: number, budgetAmount: (budgetId: string) => number): number {
  if (rule.kind === "fixed") return rule.amount ?? 0;
  if (rule.kind === "percent") return Math.floor((income * (rule.percent ?? 0)) / 100);
  return rule.budget_id ? budgetAmount(rule.budget_id) : 0;
}

export type DistRule = Rule & {
  id: string; name: string; from_account_id: string; to_account_id: string; sort_order: number;
};
export type PlannedTransfer = { rule: DistRule; amount: number };

/**
 * Turns the rules into transfers for one income. When the income landed in a known account,
 * only rules that start from that account apply. Rules that work out to zero are skipped.
 */
export function planDistribution(
  rules: DistRule[], income: number, incomeAccountId: string | null, budgetAmount: (budgetId: string) => number,
) {
  const items: PlannedTransfer[] = [];
  const skipped: { rule: DistRule; reason: string }[] = [];
  for (const rule of [...rules].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))) {
    if (incomeAccountId && rule.from_account_id !== incomeAccountId) {
      skipped.push({ rule, reason: "starts from a different account than this income" });
      continue;
    }
    const amount = ruleAmount(rule, income, budgetAmount);
    if (amount <= 0) skipped.push({ rule, reason: "works out to zero" });
    else items.push({ rule, amount });
  }
  const total = items.reduce((s, i) => s + i.amount, 0);
  return { items, skipped, total, left: income - total };
}
