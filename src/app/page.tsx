import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/submit-button";
import { ProgressBar } from "@/components/progress-bar";
import { formatAmount } from "@/lib/money";
import { budgetPeriod, today } from "@/lib/period";
import { forecast } from "@/lib/budget";
import { fetchAll } from "@/lib/fetch-all";
import { loadBudgetView } from "@/lib/budget-data";
import { loadGoals } from "@/lib/goal-data";
import { postDueRecurring } from "@/lib/auto-post";
import { buildAlerts } from "@/lib/alerts";
import { AlertList } from "@/components/alert-list";
import { loadQuickAddData } from "@/lib/quick-add-data";
import { QuickAdd } from "@/components/quick-add";
import { dueOccurrences, type Frequency } from "@/lib/recurring";
import { createHousehold, joinHousehold } from "./actions";
import { getI18n } from "@/lib/i18n/server";
import { localizeMonths } from "@/lib/i18n/core";

const DAY = 86_400_000;
const shift = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const input = "rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";
const card = "rounded-md border border-zinc-300 p-4 dark:border-zinc-700";


export default async function Home({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { t: tr, locale } = await getI18n();
  const { p } = await searchParams;
  const supabase = await createClient();
  const { data: household } = await supabase
    .from("households").select("id, name, currency, month_start_day, alert_threshold_pct").limit(1).maybeSingle();

  if (!household) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 p-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">{tr("Budget Tracker")}</h1>
          <form action="/auth/signout" method="post"><SubmitButton className="text-sm underline">{tr("Sign out")}</SubmitButton></form>
        </header>
        <form action={createHousehold} className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">{tr("Create a household")}</h2>
          <input className={input} name="name" placeholder={tr("e.g. Home")} />
          <SubmitButton className="rounded-md bg-zinc-900 px-3 py-2 text-white dark:bg-white dark:text-zinc-900">{tr("Create")}</SubmitButton>
        </form>
        <form action={joinHousehold} className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">{tr("Or join with an invite code")}</h2>
          <input className={input} name="code" placeholder={tr("Invite code")} required />
          <SubmitButton className="rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700">{tr("Join")}</SubmitButton>
        </form>
      </main>
    );
  }

  const day = household.month_start_day as number;
  const now = today();
  const focus = p && /^\d{4}-\d{2}-\d{2}$/.test(p) ? p : now;
  const period = budgetPeriod(focus, day);
  const prev = budgetPeriod(shift(period.start, -1), day);
  const next = budgetPeriod(shift(period.end, 1), day);

  // Six periods ending with the one shown, for the trend.
  const periods = [period];
  for (let i = 0; i < 5; i++) periods.unshift(budgetPeriod(shift(periods[0].start, -1), day));

  // Add automatic recurring entries that came due since the app was last opened.
  await postDueRecurring(supabase, household.id, now);

  const [view, { data: flow }, { data: accounts }, { data: balances }, { data: cats }, { data: deposits }, { data: manualRules }, goals, quick] = await Promise.all([
    loadBudgetView(supabase, period, now),
    fetchAll<{ kind: string; amount: number; category_id: string | null; occurred_on: string }>((a, b) =>
      supabase.from("transactions").select("kind,amount,category_id,occurred_on")
        .in("kind", ["income", "expense"]).gte("occurred_on", periods[0].start).lte("occurred_on", period.end)
        .order("occurred_on").order("id").range(a, b)).then((data) => ({ data })),
    supabase.from("accounts").select("id,name,parent_id,type").eq("archived", false),
    supabase.from("account_balances").select("account_id,balance"),
    supabase.from("categories").select("id,name"),
    supabase.from("deposits").select("name,principal,maturity_date,interest_rate_pct").eq("status", "active")
      .lte("maturity_date", shift(now, 60)).order("maturity_date"),
    supabase.from("recurring_rules").select("id,name,amount,start_on,frequency,every,next_index,ends_on")
      .eq("active", true).eq("auto_post", false),
    loadGoals(supabase, now),
    loadQuickAddData(supabase),
  ]);
  const dueRules = (manualRules ?? []).filter((r) => dueOccurrences({ ...r, frequency: r.frequency as Frequency }, now, 1).length > 0);
  const activeGoals = goals.filter((g) => !g.archived).slice(0, 3);

  // Totals per period (transfers are excluded by the kind filter above).
  const perPeriod = periods.map((pp) => ({ pp, income: 0, spending: 0 }));
  const byCategory = new Map<string, number>();
  for (const t of flow ?? []) {
    const slot = perPeriod.find((x) => t.occurred_on >= x.pp.start && t.occurred_on <= x.pp.end);
    if (!slot) continue;
    const amt = Number(t.amount);
    if (t.kind === "income") slot.income += amt;
    else {
      slot.spending -= amt;
      if (slot === perPeriod[perPeriod.length - 1]) {
        const k = (t.category_id as string | null) ?? "none";
        byCategory.set(k, (byCategory.get(k) ?? 0) - amt);
      }
    }
  }
  const current = perPeriod[perPeriod.length - 1];
  const catName = new Map((cats ?? []).map((c) => [c.id as string, c.name as string]));
  const topCats = [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxFlow = Math.max(1, ...perPeriod.flatMap((x) => [x.income, x.spending]));

  const bal = new Map((balances ?? []).map((b) => [b.account_id as string, Number(b.balance)]));
  const accs = accounts ?? [];
  const netWorth = accs.reduce((s, a) => s + (bal.get(a.id) ?? 0), 0);
  const tops = accs.filter((a) => !a.parent_id).map((a) => ({
    a, total: accs.filter((c) => c.parent_id === a.id).reduce((s, c) => s + (bal.get(c.id) ?? 0), bal.get(a.id) ?? 0),
  })).sort((x, y) => y.total - x.total);

  const alerts = buildAlerts({
    lines: view.lines, thresholdPct: household.alert_threshold_pct, today: now, money: formatAmount, t: tr,
    dueRules: dueRules.map((r) => ({ id: r.id, name: r.name })),
    deposits: deposits ?? [], goals: goals.filter((g) => !g.archived),
  });
  const spendForecast = forecast(current.spending, period.start, period.end, now);
  const watch = view.lines.filter((l) => l.status !== "ok").slice(0, 5);
  const totalPct = view.budgeted ? (view.spent / view.budgeted) * 100 : 0;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold">{household.name}</h1>
          <p className="text-xs text-zinc-500">{household.currency} · {tr("budget month starts on day {day}", { day: household.month_start_day })}</p>
        </div>
      </header>

      <QuickAdd data={quick} today={now} />

      {alerts.length > 0 && (
        <section aria-label={tr("Alerts")} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-medium">{tr("Needs your attention")} <span className="text-xs font-normal text-zinc-500">({alerts.length})</span></h2>
            <Link className="text-xs underline" href="/alerts">{tr("All alerts")}</Link>
          </div>
          <AlertList alerts={alerts.slice(0, 4)} />
        </section>
      )}

      <div className="flex items-center justify-between text-sm">
        <Link className="underline" href={`/?p=${prev.start}`}>‹ {localizeMonths(prev.label, locale)}</Link>
        <span className="text-center font-medium">{localizeMonths(period.label, locale)}<span className="block text-xs font-normal text-zinc-500">{period.start} – {period.end}</span></span>
        <Link className="underline" href={`/?p=${next.start}`}>{localizeMonths(next.label, locale)} ›</Link>
      </div>

      <section className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">{tr("Income")}<br /><strong className="text-green-700">{formatAmount(current.income)}</strong></div>
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">{tr("Spending")}<br /><strong className="text-red-700">{formatAmount(current.spending)}</strong></div>
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">{tr("Net")}<br /><strong>{formatAmount(current.income - current.spending)}</strong></div>
      </section>
      {spendForecast.daysLeft > 0 && (
        <p className="-mt-3 text-xs text-zinc-500">
          {tr("{n} days left. At this pace you will spend {amount} this period. Transfers between your own accounts are not counted.", { n: spendForecast.daysLeft, amount: formatAmount(spendForecast.projected) })}
        </p>
      )}

      <section className={card}>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-medium">{tr("Budgets")}</h2>
          <Link className="text-xs underline" href={`/budgets?p=${period.start}`}>{tr("Manage")}</Link>
        </div>
        {view.lines.length === 0 ? (
          <p className="text-sm text-zinc-500">{tr("No budgets yet.")} <Link className="underline" href="/budgets">{tr("Add one")}</Link> {tr("to see how you are doing.")}</p>
        ) : (
          <>
            <div className="flex justify-between text-sm"><span>{tr("{spent} of {budgeted}", { spent: formatAmount(view.spent), budgeted: formatAmount(view.budgeted) })}</span><span>{Math.round(totalPct)}%</span></div>
            <div className="my-2"><ProgressBar pct={totalPct} label={tr("Total budget used")} /></div>
            <p className="text-xs text-zinc-500">
              {view.budgeted - view.spent >= 0 ? tr("{amount} left", { amount: formatAmount(view.budgeted - view.spent) }) : tr("{amount} over", { amount: formatAmount(view.spent - view.budgeted) })}
              {" · "}{tr("spending without a budget: {amount}", { amount: formatAmount(view.unbudgeted) })}
            </p>
            {watch.length > 0 && (
              <ul className="mt-3 flex flex-col gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                {watch.map((l) => (
                  <li key={l.budget.id} className="text-sm">
                    <div className="flex justify-between"><span>{l.categoryName}</span><span>{formatAmount(l.spent)} / {formatAmount(l.amount)}</span></div>
                    <ProgressBar pct={l.pct} label={`${l.categoryName} used`} />
                    <p className="text-xs text-amber-700">{l.status === "over" ? "Over budget" : `Heading over: ${formatAmount(l.forecast.projected)} at this pace`}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {activeGoals.length > 0 && (
        <section className={card}>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-medium">{tr("Goals")}</h2>
            <Link className="text-xs underline" href="/goals">{tr("Manage")}</Link>
          </div>
          <ul className="flex flex-col gap-3">
            {activeGoals.map((g) => (
              <li key={g.id} className="text-sm">
                <div className="flex justify-between gap-2"><span className="min-w-0 break-words">{g.name}</span><span className="shrink-0">{Math.round(g.forecast.pct)}%</span></div>
                <ProgressBar pct={g.forecast.pct} label={tr("{name} progress", { name: g.name })} />
                <p className="text-xs text-zinc-500">
                  {g.forecast.status === "done" ? tr("Reached") : g.forecast.status === "behind" ? tr("Behind: needs {amount} a month", { amount: formatAmount(g.forecast.requiredPerMonth ?? 0) }) : g.forecast.projectedDate ? tr("Around {date}", { date: g.forecast.projectedDate }) : tr("No savings pace yet")}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card}>
        <h2 className="mb-2 font-medium">{tr("Where the money went")}</h2>
        {topCats.length === 0 ? <p className="text-sm text-zinc-500">{tr("No spending this period.")}</p> : (
          <ul className="flex flex-col gap-2">
            {topCats.map(([id, amount]) => (
              <li key={id} className="text-sm">
                <div className="flex justify-between"><span>{id === "none" ? "Uncategorized" : catName.get(id) ?? "Category"}</span><span>{formatAmount(amount)}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div className="h-full bg-zinc-700 dark:bg-zinc-300" style={{ width: `${current.spending ? (amount / current.spending) * 100 : 0}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-2 font-medium">{tr("Last 6 budget months")}</h2>
        <div className="flex h-32 items-end gap-2" role="img" aria-label={tr("Income and spending for the last six budget months")}>
          {perPeriod.map((x) => (
            <div key={x.pp.start} className="flex h-full flex-1 flex-col justify-end gap-1">
              <div className="flex h-full items-end justify-center gap-1">
                <div className="w-1/2 bg-green-600" style={{ height: `${(x.income / maxFlow) * 100}%` }} title={`${tr("Income")} ${formatAmount(x.income)}`} />
                <div className="w-1/2 bg-red-600" style={{ height: `${(x.spending / maxFlow) * 100}%` }} title={`${tr("Spending")} ${formatAmount(x.spending)}`} />
              </div>
              <span className="text-center text-[10px] text-zinc-500">{localizeMonths(x.pp.label, locale).slice(0, 3)}</span>
            </div>
          ))}
        </div>
        <p className="mt-1 text-xs text-zinc-500"><span className="text-green-700">■</span> {tr("income")} <span className="text-red-700">■</span> {tr("spending")}</p>
      </section>

      <section className={card}>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-medium">{tr("Net worth")}</h2>
          <strong>{formatAmount(netWorth)}</strong>
        </div>
        <ul className="flex flex-col gap-1 text-sm">
          {tops.map(({ a, total }) => (
            <li key={a.id} className="flex justify-between gap-2"><span className="min-w-0 break-words">{a.name}</span><span className={total < 0 ? "text-red-700" : ""}>{formatAmount(total)}</span></li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-zinc-500">{tr("Credit cards count as debt. Each pocket is counted once.")}</p>
      </section>

      {(deposits ?? []).length > 0 && (
        <section className={card}>
          <h2 className="mb-2 font-medium">{tr("Deposits maturing soon")}</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {(deposits ?? []).map((d) => {
              const left = Math.round((Date.parse(d.maturity_date) - Date.parse(now)) / DAY);
              return (
                <li key={d.name + d.maturity_date} className="flex justify-between gap-2">
                  <span>{d.name} · {formatAmount(Number(d.principal))}</span>
                  <span className={left < 0 ? "text-red-700" : ""}>{left < 0 ? `${-left} days overdue` : `in ${left} days`}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
