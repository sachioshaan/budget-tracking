import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatAmount } from "@/lib/money";
import { budgetPeriod, today } from "@/lib/period";
import { loadBudgetView } from "@/lib/budget-data";
import { inputClass } from "@/lib/form";
import { ProgressBar } from "@/components/progress-bar";
import { SubmitButton } from "@/components/submit-button";
import { clearOverride, deleteBudget, setOverride, updateBudget } from "./actions";
import { BudgetFields, TYPE_LABEL } from "./budget-fields";
import { getI18n } from "@/lib/i18n/server";
import { localizeMonths } from "@/lib/i18n/core";

type Cat = { id: string; name: string };
const btn = "rounded-md border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700";
const DAY = 86_400_000;
const shift = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; p?: string; saved?: string }>;
}) {
  const { t: tr, locale } = await getI18n();
  const { error, p, saved } = await searchParams;
  const supabase = await createClient();
  const { data: household } = await supabase.from("households").select("month_start_day").limit(1).single();
  if (!household) return <main className="p-6">{tr("Create a household first.")}</main>;

  const now = today();
  const focus = p && /^\d{4}-\d{2}-\d{2}$/.test(p) ? p : now;
  const period = budgetPeriod(focus, household.month_start_day);
  const prev = budgetPeriod(shift(period.start, -1), household.month_start_day);
  const next = budgetPeriod(shift(period.end, 1), household.month_start_day);

  const [view, { data: cats }, { data: allBudgets }] = await Promise.all([
    loadBudgetView(supabase, period, now),
    supabase.from("categories").select("id,name").eq("kind", "expense").eq("archived", false).order("name"),
    supabase.from("budgets").select("id,category_id,type,amount,starts_on,ends_on,notes").order("starts_on"),
  ]);
  const categories = (cats ?? []) as Cat[];
  const shownIds = new Set(view.lines.map((l) => l.budget.id));
  const notShown = (allBudgets ?? []).filter((b) => !shownIds.has(b.id));
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const totalPct = view.budgeted ? (view.spent / view.budgeted) * 100 : 0;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Budgets")}</h1>
        <Link href="/budgets/new" className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white dark:bg-white dark:text-zinc-900">
          + {tr("Add budget")}
        </Link>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}
      {saved && (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">
          {tr("Budget saved.")} <Link className="underline" href="/budgets/new">{tr("Add another")}</Link>
        </p>
      )}

      <div className="flex items-center justify-between text-sm">
        <Link className="underline" href={`/budgets?p=${prev.start}`}>‹ {localizeMonths(prev.label, locale)}</Link>
        <span className="text-center font-medium">{localizeMonths(period.label, locale)}<span className="block text-xs font-normal text-zinc-500">{period.start} – {period.end}</span></span>
        <Link className="underline" href={`/budgets?p=${next.start}`}>{localizeMonths(next.label, locale)} ›</Link>
      </div>

      <section className="rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
        <div className="flex justify-between text-sm"><span>{tr("Budgeted")}</span><strong>{formatAmount(view.budgeted)}</strong></div>
        <div className="flex justify-between text-sm"><span>{tr("Spent on budgeted categories")}</span><strong>{formatAmount(view.spent)}</strong></div>
        <div className="my-2"><ProgressBar pct={totalPct} label={tr("Total budget used")} /></div>
        <div className="flex justify-between text-sm"><span>{tr("Left")}</span><strong className={view.budgeted - view.spent < 0 ? "text-red-700" : ""}>{formatAmount(view.budgeted - view.spent)}</strong></div>
        <p className="mt-2 text-xs text-zinc-500">{tr("Spending with no budget this period: {amount}", { amount: formatAmount(view.unbudgeted) })}</p>
      </section>

      <ul className="flex flex-col gap-3">
        {view.lines.map((l) => {
          const b = l.budget;
          const hasOverride = view.overrides.some((o) => o.budget_id === b.id && o.period_start === period.start);
          return (
            <li key={b.id} className="rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="min-w-0 break-words font-medium">{l.categoryName} <span className="text-xs font-normal text-zinc-500">{tr(TYPE_LABEL[b.type])}</span></h2>
                <span className="shrink-0 text-sm">{formatAmount(l.spent)} / {formatAmount(l.amount)}</span>
              </div>
              <div className="my-2"><ProgressBar pct={l.pct} label={tr("{name} budget used", { name: l.categoryName })} /></div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                {l.remaining >= 0 ? tr("{amount} left", { amount: formatAmount(l.remaining) }) : <span className="text-red-700">{tr("{amount} over", { amount: formatAmount(-l.remaining) })}</span>}
                {l.forecast.daysLeft > 0 && ` · ${tr("{n} days left", { n: l.forecast.daysLeft })} · ${tr("at this pace {amount}", { amount: formatAmount(l.forecast.projected) })}`}
                {l.status === "over_pace" && <span className="text-amber-700"> {tr("· heading over budget")}</span>}
                {b.type === "one_time" && ` · ${tr("{from} to {to}", { from: b.starts_on, to: b.ends_on ?? "" })}`}
                {hasOverride && ` · ${tr("amount set for this period")}`}
              </p>
              <details className="mt-2">
                <summary className="cursor-pointer text-xs underline">{tr("edit")}</summary>
                <div className="mt-2 flex flex-col gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
                  {b.type === "recurring_variable" && (
                    <form action={setOverride} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="budget_id" value={b.id} />
                      <input type="hidden" name="period_start" value={period.start} />
                      <label className="flex flex-col text-xs">{tr("Amount for {period}", { period: localizeMonths(period.label, locale) })}
                        <input className={inputClass} name="amount" defaultValue={l.amount / 100} inputMode="decimal" />
                      </label>
                      <SubmitButton className={btn}>{tr("Set for this period")}</SubmitButton>
                    </form>
                  )}
                  {hasOverride && (
                    <form action={clearOverride}>
                      <input type="hidden" name="budget_id" value={b.id} />
                      <input type="hidden" name="period_start" value={period.start} />
                      <SubmitButton className="text-xs underline">{tr("Use the default amount again")}</SubmitButton>
                    </form>
                  )}
                  <form action={updateBudget} className="flex flex-col gap-2">
                    <input type="hidden" name="id" value={b.id} />
                    <BudgetFields b={b} categories={categories} defaultStart={period.start} />
                    <SubmitButton className={`${btn} self-start`}>{tr("Save")}</SubmitButton>
                  </form>
                  <details>
                    <summary className="cursor-pointer text-xs text-red-600 underline">{tr("Delete")}</summary>
                    <form action={deleteBudget} className="mt-1">
                      <input type="hidden" name="id" value={b.id} />
                      <p className="mb-1 text-xs">{tr("Delete the {name} budget for all periods? Your transactions are not affected.", { name: l.categoryName })}</p>
                      <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-xs text-white">{tr("Yes, delete")}</SubmitButton>
                    </form>
                  </details>
                </div>
              </details>
            </li>
          );
        })}
        {view.lines.length === 0 && <li className="text-sm text-zinc-500">{tr("No budgets apply to this period. Add one below.")}</li>}
      </ul>

      {notShown.length > 0 && (
        <section>
          <h2 className="mb-1 text-sm font-medium">{tr("Other budgets (not active in {period})", { period: localizeMonths(period.label, locale) })}</h2>
          <ul className="flex flex-col gap-2">
            {notShown.map((b) => (
              <li key={b.id} className="text-sm">
                <details>
                  <summary className="cursor-pointer">
                    {catName.get(b.category_id) ?? tr("Category")} · {tr(TYPE_LABEL[b.type])} · {formatAmount(Number(b.amount))} · {b.starts_on}{b.ends_on ? ` ${tr("to {date}", { date: b.ends_on })}` : ` ${tr("onward")}`}
                  </summary>
                  <div className="mt-2 flex flex-col gap-2 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
                    <form action={updateBudget} className="flex flex-col gap-2">
                      <input type="hidden" name="id" value={b.id} />
                      <BudgetFields b={{ ...b, amount: Number(b.amount) }} categories={categories} defaultStart={period.start} />
                      <SubmitButton className={`${btn} self-start`}>{tr("Save")}</SubmitButton>
                    </form>
                    <form action={deleteBudget}>
                      <input type="hidden" name="id" value={b.id} />
                      <SubmitButton className="text-xs text-red-600 underline">{tr("Delete")}</SubmitButton>
                    </form>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

    </main>
  );
}
