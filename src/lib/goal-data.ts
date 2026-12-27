import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./fetch-all.ts";
import { goalForecast, observedMonthlyRate, type GoalForecast } from "./goals.ts";

export type Goal = {
  id: string; name: string; target_amount: number; target_date: string | null; account_id: string | null;
  saved_amount: number; monthly_plan: number | null; notes: string | null; archived: boolean;
};
export type GoalView = Goal & {
  current: number; observedRate: number | null; rate: number; rateSource: "plan" | "history" | "none"; forecast: GoalForecast;
};

const DAY = 86_400_000;

/** Goals with their progress. A linked account counts its own balance plus its pockets. */
export async function loadGoals(supabase: SupabaseClient, today: string): Promise<GoalView[]> {
  const [{ data: goalRows }, { data: accounts }, { data: balances }] = await Promise.all([
    supabase.from("goals").select("*").order("created_at"),
    supabase.from("accounts").select("id,parent_id"),
    supabase.from("account_balances").select("account_id,balance"),
  ]);
  const goals = (goalRows ?? []).map((g) => ({
    ...g, target_amount: Number(g.target_amount), saved_amount: Number(g.saved_amount),
    monthly_plan: g.monthly_plan === null ? null : Number(g.monthly_plan),
  })) as Goal[];
  const bal = new Map((balances ?? []).map((b) => [b.account_id as string, Number(b.balance)]));
  const kids = (id: string) => (accounts ?? []).filter((a) => a.parent_id === id).map((a) => a.id as string);
  const idsFor = (id: string) => [id, ...kids(id)];

  const linked = [...new Set(goals.flatMap((g) => (g.account_id ? idsFor(g.account_id) : [])))];
  const since = new Date(Date.parse(today) - 90 * DAY).toISOString().slice(0, 10);
  const moves = linked.length
    ? await fetchAll<{ account_id: string; amount: number }>((a, b) =>
        supabase.from("transactions").select("account_id,amount").in("account_id", linked)
          .gte("occurred_on", since).lte("occurred_on", today).order("occurred_on").order("id").range(a, b))
    : [];

  return goals.map((g) => {
    const ids = g.account_id ? idsFor(g.account_id) : null;
    const current = ids ? ids.reduce((s, id) => s + (bal.get(id) ?? 0), 0) : g.saved_amount;
    const observedRate = ids
      ? observedMonthlyRate(moves.filter((m) => ids.includes(m.account_id)).reduce((s, m) => s + Number(m.amount), 0))
      : null;
    const rate = g.monthly_plan ?? (observedRate && observedRate > 0 ? observedRate : 0);
    const rateSource = g.monthly_plan ? "plan" : observedRate && observedRate > 0 ? "history" : "none";
    return {
      ...g, current, observedRate, rate, rateSource,
      forecast: goalForecast({ target: g.target_amount, current, targetDate: g.target_date, today, monthlyRate: rate }),
    } as GoalView;
  });
}
