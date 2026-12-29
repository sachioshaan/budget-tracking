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
import { loadQuickAddData } from "@/lib/quick-add-data";
import { QuickAdd } from "@/components/quick-add";
import { dueOccurrences, type Frequency } from "@/lib/recurring";
import { createHousehold, joinHousehold } from "./actions";

const DAY = 86_400_000;
const shift = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const input = "rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";
const card = "rounded-md border border-zinc-300 p-4 dark:border-zinc-700";

const NAV: [string, string][] = [
  ["/transactions", "Transactions"], ["/budgets", "Budgets"], ["/goals", "Goals"], ["/recurring", "Recurring"], ["/rules", "Category rules"], ["/allocations", "Distribute income"],
  ["/import", "Import"], ["/accounts", "Accounts"], ["/categories", "Categories"], ["/tags", "Tags"],
  ["/deposits", "Deposits"], ["/settings", "Settings"],
];

export default async function Home({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const supabase = await createClient();
  const { data: household } = await supabase
    .from("households").select("id, name, currency, month_start_day").limit(1).maybeSingle();

  if (!household) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 p-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Budget Tracker</h1>
          <form action="/auth/signout" method="post"><SubmitButton className="text-sm underline">Sign out</SubmitButton></form>
        </header>
        <form action={createHousehold} className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Create a household</h2>
          <input className={input} name="name" placeholder="e.g. Home" />
          <SubmitButton className="rounded-md bg-zinc-900 px-3 py-2 text-white dark:bg-white dark:text-zinc-900">Create</SubmitButton>
        </form>
        <form action={joinHousehold} className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Or join with an invite code</h2>
          <input className={input} name="code" placeholder="Invite code" required />
          <SubmitButton className="rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700">Join</SubmitButton>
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

  const spendForecast = forecast(current.spending, period.start, period.end, now);
  const watch = view.lines.filter((l) => l.status !== "ok").slice(0, 5);
  const totalPct = view.budgeted ? (view.spent / view.budgeted) * 100 : 0;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold">{household.name}</h1>
          <p className="text-xs text-zinc-500">{household.currency} · budget month starts on day {household.month_start_day}</p>
        </div>
        <form action="/auth/signout" method="post"><SubmitButton className="text-sm underline">Sign out</SubmitButton></form>
      </header>

      <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm underline">
        {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
      </nav>

      <QuickAdd data={quick} today={now} />

      <div className="flex items-center justify-between text-sm">
        <Link className="underline" href={`/?p=${prev.start}`}>‹ {prev.label}</Link>
        <span className="text-center font-medium">{period.label}<span className="block text-xs font-normal text-zinc-500">{period.start} – {period.end}</span></span>
        <Link className="underline" href={`/?p=${next.start}`}>{next.label} ›</Link>
      </div>

      <section className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">Income<br /><strong className="text-green-700">{formatAmount(current.income)}</strong></div>
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">Spending<br /><strong className="text-red-700">{formatAmount(current.spending)}</strong></div>
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">Net<br /><strong>{formatAmount(current.income - current.spending)}</strong></div>
      </section>
      {spendForecast.daysLeft > 0 && (
        <p className="-mt-3 text-xs text-zinc-500">
          {spendForecast.daysLeft} days left. At this pace you will spend {formatAmount(spendForecast.projected)} this period.
          Transfers between your own accounts are not counted.
        </p>
      )}

      <section className={card}>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-medium">Budgets</h2>
          <Link className="text-xs underline" href={`/budgets?p=${period.start}`}>Manage</Link>
        </div>
        {view.lines.length === 0 ? (
          <p className="text-sm text-zinc-500">No budgets yet. <Link className="underline" href="/budgets">Add one</Link> to see how you are doing.</p>
        ) : (
          <>
            <div className="flex justify-between text-sm"><span>{formatAmount(view.spent)} of {formatAmount(view.budgeted)}</span><span>{Math.round(totalPct)}%</span></div>
            <div className="my-2"><ProgressBar pct={totalPct} label="Total budget used" /></div>
            <p className="text-xs text-zinc-500">
              {view.budgeted - view.spent >= 0 ? `${formatAmount(view.budgeted - view.spent)} left` : `${formatAmount(view.spent - view.budgeted)} over`}
              {" · "}spending without a budget: {formatAmount(view.unbudgeted)}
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

      {dueRules.length > 0 && (
        <section className="rounded-md border border-amber-400 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-medium">{dueRules.length} recurring item{dueRules.length === 1 ? "" : "s"} waiting for you</p>
          <p className="text-xs">{dueRules.map((r) => r.name).join(", ")}. <Link className="underline" href="/recurring">Review</Link></p>
        </section>
      )}

      {activeGoals.length > 0 && (
        <section className={card}>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-medium">Goals</h2>
            <Link className="text-xs underline" href="/goals">Manage</Link>
          </div>
          <ul className="flex flex-col gap-3">
            {activeGoals.map((g) => (
              <li key={g.id} className="text-sm">
                <div className="flex justify-between gap-2"><span className="min-w-0 break-words">{g.name}</span><span className="shrink-0">{Math.round(g.forecast.pct)}%</span></div>
                <ProgressBar pct={g.forecast.pct} label={`${g.name} progress`} />
                <p className="text-xs text-zinc-500">
                  {g.forecast.status === "done" ? "Reached" : g.forecast.status === "behind" ? `Behind: needs ${formatAmount(g.forecast.requiredPerMonth ?? 0)} a month` : g.forecast.projectedDate ? `Around ${g.forecast.projectedDate}` : "No savings pace yet"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card}>
        <h2 className="mb-2 font-medium">Where the money went</h2>
        {topCats.length === 0 ? <p className="text-sm text-zinc-500">No spending this period.</p> : (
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
        <h2 className="mb-2 font-medium">Last 6 budget months</h2>
        <div className="flex h-32 items-end gap-2" role="img" aria-label="Income and spending for the last six budget months">
          {perPeriod.map((x) => (
            <div key={x.pp.start} className="flex h-full flex-1 flex-col justify-end gap-1">
              <div className="flex h-full items-end justify-center gap-1">
                <div className="w-1/2 bg-green-600" style={{ height: `${(x.income / maxFlow) * 100}%` }} title={`Income ${formatAmount(x.income)}`} />
                <div className="w-1/2 bg-red-600" style={{ height: `${(x.spending / maxFlow) * 100}%` }} title={`Spending ${formatAmount(x.spending)}`} />
              </div>
              <span className="text-center text-[10px] text-zinc-500">{x.pp.label.slice(0, 3)}</span>
            </div>
          ))}
        </div>
        <p className="mt-1 text-xs text-zinc-500"><span className="text-green-700">■</span> income <span className="text-red-700">■</span> spending</p>
      </section>

      <section className={card}>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-medium">Net worth</h2>
          <strong>{formatAmount(netWorth)}</strong>
        </div>
        <ul className="flex flex-col gap-1 text-sm">
          {tops.map(({ a, total }) => (
            <li key={a.id} className="flex justify-between gap-2"><span className="min-w-0 break-words">{a.name}</span><span className={total < 0 ? "text-red-700" : ""}>{formatAmount(total)}</span></li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-zinc-500">Credit cards count as debt. Each pocket is counted once.</p>
      </section>

      {(deposits ?? []).length > 0 && (
        <section className={card}>
          <h2 className="mb-2 font-medium">Deposits maturing soon</h2>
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
