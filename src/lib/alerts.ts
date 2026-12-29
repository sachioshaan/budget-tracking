// Things that need attention, worked out from data already on the dashboard.

import type { BudgetLine } from "./budget.ts";
import type { GoalForecast } from "./goals.ts";

export type Severity = "high" | "medium" | "info";
export type Alert = { id: string; severity: Severity; title: string; detail: string; href: string };

type Money = (hundredths: number) => string;

const RANK: Record<Severity, number> = { high: 0, medium: 1, info: 2 };
const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

export function buildAlerts(input: {
  lines: (BudgetLine & { categoryName: string })[];
  thresholdPct: number;
  dueRules: { id: string; name: string }[];
  deposits: { name: string; maturity_date: string }[];
  goals: { id: string; name: string; forecast: GoalForecast }[];
  today: string;
  money: Money;
}): Alert[] {
  const { lines, thresholdPct, dueRules, deposits, goals, today, money } = input;
  const out: Alert[] = [];

  for (const l of lines) {
    const href = "/budgets";
    if (l.spent > l.amount) {
      out.push({ id: `over-${l.budget.id}`, severity: "high", href, title: `${l.categoryName} is over budget`,
        detail: `${money(l.spent)} spent of ${money(l.amount)}: ${money(l.spent - l.amount)} over.` });
    } else if (l.pct >= thresholdPct) {
      out.push({ id: `near-${l.budget.id}`, severity: "medium", href, title: `${l.categoryName} has used ${Math.floor(l.pct)}% of its budget`,
        detail: `${money(l.remaining)} left${l.forecast.daysLeft > 0 ? ` for ${l.forecast.daysLeft} more days` : ""}.` });
    } else if (l.status === "over_pace") {
      out.push({ id: `pace-${l.budget.id}`, severity: "medium", href, title: `${l.categoryName} is heading over budget`,
        detail: `At this pace you will spend ${money(l.forecast.projected)} against ${money(l.amount)}.` });
    }
  }

  for (const r of dueRules) {
    out.push({ id: `due-${r.id}`, severity: "info", href: "/recurring", title: `${r.name} is due`, detail: "Add it or skip it." });
  }

  for (const d of deposits) {
    const left = daysBetween(today, d.maturity_date);
    if (left < 0) out.push({ id: `dep-${d.name}-${d.maturity_date}`, severity: "high", href: "/deposits", title: `${d.name} matured ${-left} days ago`, detail: "Move the money or renew it." });
    else if (left <= 7) out.push({ id: `dep-${d.name}-${d.maturity_date}`, severity: "medium", href: "/deposits", title: `${d.name} matures ${left === 0 ? "today" : `in ${left} days`}`, detail: `Maturity date ${d.maturity_date}.` });
  }

  for (const g of goals) {
    if (g.forecast.status === "behind") {
      out.push({ id: `goal-${g.id}`, severity: "info", href: "/goals", title: `${g.name} is behind schedule`,
        detail: g.forecast.requiredPerMonth ? `Add ${money(g.forecast.requiredPerMonth)} a month to reach it on time.` : "Add more each month to reach it on time." });
    }
  }

  return out.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}
