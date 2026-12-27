// Savings goal progress and forecast.

const DAY = 86_400_000;
const MONTH_DAYS = 30.4375;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);

export type GoalStatus = "done" | "on_track" | "behind" | "no_rate" | "no_deadline";

export type GoalForecast = {
  remaining: number;
  pct: number;
  /** Date the goal is reached at the current monthly rate, or null if nothing is being added. */
  projectedDate: string | null;
  /** What to add each month to hit the target date. */
  requiredPerMonth: number | null;
  status: GoalStatus;
};

export function goalForecast(input: {
  target: number; current: number; targetDate: string | null; today: string; monthlyRate: number;
}): GoalForecast {
  const { target, current, targetDate, today, monthlyRate } = input;
  const remaining = Math.max(0, target - current);
  const pct = target > 0 ? Math.min(100, (Math.max(0, current) / target) * 100) : 0;
  if (remaining === 0) return { remaining, pct: 100, projectedDate: today, requiredPerMonth: 0, status: "done" };

  const projectedDate = monthlyRate > 0 ? addDays(today, Math.ceil((remaining / monthlyRate) * MONTH_DAYS)) : null;
  let requiredPerMonth: number | null = null;
  if (targetDate && targetDate > today) requiredPerMonth = Math.ceil(remaining / (days(today, targetDate) / MONTH_DAYS));

  let status: GoalStatus;
  if (!targetDate) status = monthlyRate > 0 ? "no_deadline" : "no_rate";
  else if (monthlyRate <= 0) status = "no_rate";
  else status = projectedDate! <= targetDate ? "on_track" : "behind";
  return { remaining, pct, projectedDate, requiredPerMonth, status };
}

/** Average added per month over the last `windowDays` days (net of withdrawals). */
export function observedMonthlyRate(netChange: number, windowDays = 90): number {
  return Math.round(netChange / (windowDays / MONTH_DAYS));
}
