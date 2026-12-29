// Things that need attention, worked out from data already on the dashboard.

import type { BudgetLine } from "./budget.ts";
import type { GoalForecast } from "./goals.ts";
import type { T } from "./i18n/core.ts";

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
  t: T;
}): Alert[] {
  const { lines, thresholdPct, dueRules, deposits, goals, today, money, t } = input;
  const out: Alert[] = [];

  for (const l of lines) {
    const href = "/budgets";
    if (l.spent > l.amount) {
      out.push({ id: `over-${l.budget.id}`, severity: "high", href, title: t("{name} is over budget", { name: l.categoryName }),
        detail: t("{spent} spent of {amount}: {over} over.", { spent: money(l.spent), amount: money(l.amount), over: money(l.spent - l.amount) }) });
    } else if (l.pct >= thresholdPct) {
      out.push({ id: `near-${l.budget.id}`, severity: "medium", href, title: t("{name} has used {pct}% of its budget", { name: l.categoryName, pct: Math.floor(l.pct) }),
        detail: l.forecast.daysLeft > 0
          ? t("{amount} left for {n} more days.", { amount: money(l.remaining), n: l.forecast.daysLeft })
          : t("{amount} left.", { amount: money(l.remaining) }) });
    } else if (l.status === "over_pace") {
      out.push({ id: `pace-${l.budget.id}`, severity: "medium", href, title: t("{name} is heading over budget", { name: l.categoryName }),
        detail: t("At this pace you will spend {projected} against {amount}.", { projected: money(l.forecast.projected), amount: money(l.amount) }) });
    }
  }

  for (const r of dueRules) {
    out.push({ id: `due-${r.id}`, severity: "info", href: "/recurring", title: t("{name} is due", { name: r.name }), detail: t("Add it or skip it.") });
  }

  for (const d of deposits) {
    const left = daysBetween(today, d.maturity_date);
    if (left < 0) out.push({ id: `dep-${d.name}-${d.maturity_date}`, severity: "high", href: "/deposits", title: t("{name} matured {n} days ago", { name: d.name, n: -left }), detail: t("Move the money or renew it.") });
    else if (left <= 7) out.push({ id: `dep-${d.name}-${d.maturity_date}`, severity: "medium", href: "/deposits", title: left === 0 ? t("{name} matures today", { name: d.name }) : t("{name} matures in {n} days", { name: d.name, n: left }), detail: t("Maturity date {date}.", { date: d.maturity_date }) });
  }

  for (const g of goals) {
    if (g.forecast.status === "behind") {
      out.push({ id: `goal-${g.id}`, severity: "info", href: "/goals", title: t("{name} is behind schedule", { name: g.name }),
        detail: g.forecast.requiredPerMonth ? t("Add {amount} a month to reach it on time.", { amount: money(g.forecast.requiredPerMonth) }) : t("Add more each month to reach it on time.") });
    }
  }

  return out.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}
