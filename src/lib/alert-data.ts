import type { SupabaseClient } from "@supabase/supabase-js";
import { buildAlerts, type Alert } from "./alerts.ts";
import { loadBudgetView } from "./budget-data.ts";
import { loadGoals } from "./goal-data.ts";
import { dueOccurrences, type Frequency } from "./recurring.ts";
import { budgetPeriod } from "./period.ts";
import { formatAmount } from "./money.ts";
import type { T } from "./i18n/core.ts";

const DAY = 86_400_000;

/** Everything that needs attention today. */
export async function loadAlerts(supabase: SupabaseClient, today: string, t: T): Promise<{ alerts: Alert[]; thresholdPct: number }> {
  const { data: hh } = await supabase.from("households").select("month_start_day,alert_threshold_pct").limit(1).single();
  if (!hh) return { alerts: [], thresholdPct: 80 };
  const period = budgetPeriod(today, hh.month_start_day);
  const horizon = new Date(Date.parse(today) + 7 * DAY).toISOString().slice(0, 10);

  const [view, goals, { data: rules }, { data: deposits }] = await Promise.all([
    loadBudgetView(supabase, period, today),
    loadGoals(supabase, today),
    supabase.from("recurring_rules").select("id,name,start_on,frequency,every,next_index,ends_on").eq("active", true).eq("auto_post", false),
    supabase.from("deposits").select("name,maturity_date").eq("status", "active").lte("maturity_date", horizon),
  ]);
  const alerts = buildAlerts({
    lines: view.lines, thresholdPct: hh.alert_threshold_pct, today, money: formatAmount, t,
    dueRules: (rules ?? []).filter((r) => dueOccurrences({ ...r, frequency: r.frequency as Frequency }, today, 1).length > 0),
    deposits: deposits ?? [],
    goals: goals.filter((g) => !g.archived),
  });
  return { alerts, thresholdPct: hh.alert_threshold_pct };
}
