import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatAmount } from "@/lib/money";
import { accountGroups, accountLabelMap } from "@/lib/ledger";
import { amountFor, planDistribution, type Budget, type DistRule, type Override } from "@/lib/budget";
import { budgetPeriod, today } from "@/lib/period";
import { inputClass } from "@/lib/form";
import { AccountField } from "@/components/account-field";
import { SubmitButton } from "@/components/submit-button";
import { addRule, deleteRule, forgetRun, runDistribution, updateRule } from "./actions";
import { getT } from "@/lib/i18n/server";

const btn = "rounded-md border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700";

type RuleRow = DistRule;

export default async function AllocationsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; income?: string; amount?: string; date?: string }>;
}) {
  const tr = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: household } = await supabase.from("households").select("month_start_day").limit(1).single();
  if (!household) return <main className="p-6">{tr("Create a household first.")}</main>;

  const [{ data: accounts }, { data: rulesData }, { data: budgetsData }, { data: overridesData }, { data: cats }, { data: runs }, { data: incomes }] =
    await Promise.all([
      supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
      supabase.from("allocation_rules").select("id,name,from_account_id,to_account_id,kind,amount,percent,budget_id,sort_order").order("sort_order"),
      supabase.from("budgets").select("id,category_id,type,amount,starts_on,ends_on"),
      supabase.from("budget_overrides").select("budget_id,period_start,amount"),
      supabase.from("categories").select("id,name"),
      supabase.from("allocation_runs").select("id,run_on,amount,summary,income_transaction_id").order("created_at", { ascending: false }).limit(10),
      supabase.from("transactions").select("id,occurred_on,amount,merchant,account_id").eq("kind", "income")
        .order("occurred_on", { ascending: false }).limit(25),
    ]);

  const acc = accounts ?? [];
  const groups = accountGroups(acc);
  const label = accountLabelMap(acc);
  const rules: RuleRow[] = (rulesData ?? []).map((r) => ({ ...r, amount: r.amount === null ? null : Number(r.amount), percent: r.percent === null ? null : Number(r.percent) })) as RuleRow[];
  const budgets = ((budgetsData ?? []) as Budget[]).map((b) => ({ ...b, amount: Number(b.amount) }));
  const overrides = ((overridesData ?? []) as Override[]).map((o) => ({ ...o, amount: Number(o.amount) }));
  const catName = new Map((cats ?? []).map((c) => [c.id as string, c.name as string]));
  const budgetName = (id: string) => { const b = budgets.find((x) => x.id === id); return b ? `${catName.get(b.category_id) ?? tr("Budget")} (${tr(b.type.replace("_", " "))})` : tr("Budget"); };

  const done = new Set((runs ?? []).map((r) => r.income_transaction_id as string | null));
  const open = (incomes ?? []).filter((i) => !done.has(i.id));

  // Preview for the chosen income.
  let preview: ReturnType<typeof planDistribution> | null = null;
  let income = 0, date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today();
  let incomeAccount: string | null = null;
  const chosen = sp.income && sp.income !== "manual" ? open.find((i) => i.id === sp.income) : undefined;
  if (chosen) { income = Number(chosen.amount); incomeAccount = chosen.account_id; date = sp.date ?? chosen.occurred_on; }
  else if (sp.income === "manual") { income = Math.round(Number((sp.amount ?? "").replace(/[^\d]/g, "")) * 100); }
  if (income > 0) {
    const period = budgetPeriod(date, household.month_start_day);
    preview = planDistribution(rules, income, incomeAccount, (id) => {
      const b = budgets.find((x) => x.id === id);
      return b ? amountFor(b, period, overrides) : 0;
    });
  }

  const ruleFields = (r?: RuleRow) => (
    <>
      <label className="flex flex-col text-xs">{tr("Name")}<input className={inputClass} name="name" defaultValue={r?.name} placeholder={tr("e.g. Daily spending")} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Take from (where the income lands)")}<AccountField name="from_account_id" options={groups} defaultValue={r?.from_account_id} allowNew={false} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Move to (pocket or account)")}<AccountField name="to_account_id" options={groups} defaultValue={r?.to_account_id} allowNew={false} required />
      </label>
      <label className="flex flex-col text-xs">{tr("How much")}<select className={inputClass} name="kind" defaultValue={r?.kind ?? "fixed"}>
          <option value="fixed">{tr("A fixed amount")}</option>
          <option value="percent">{tr("A percent of the income")}</option>
          <option value="budget">{tr("The amount of a budget for that period")}</option>
        </select>
      </label>
      <p className="text-xs text-zinc-500">{tr("Fill in the one field that matches your choice; the others are ignored.")}</p>
      <input className={inputClass} name="amount" placeholder={tr("Fixed amount (e.g. 1.500.000)")} defaultValue={r?.amount ? r.amount / 100 : ""} inputMode="decimal" />
      <input className={inputClass} name="percent" placeholder={tr("Percent (e.g. 20)")} defaultValue={r?.percent ?? ""} inputMode="decimal" />
      <select className={inputClass} name="budget_id" defaultValue={r?.budget_id ?? ""} aria-label={tr("Budget")}>
        <option value="">{tr("Budget…")}</option>
        {budgets.map((b) => <option key={b.id} value={b.id}>{budgetName(b.id)}</option>)}
      </select>
      <label className="flex flex-col text-xs">{tr("Order (lower runs first)")}<input className={inputClass} name="sort_order" type="number" defaultValue={r?.sort_order ?? 0} />
      </label>
    </>
  );

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Income distribution")}</h1>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}
      {sp.ok && <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">{tr(sp.ok)} <Link className="underline" href="/transactions">{tr("See transactions")}</Link></p>}

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">{tr("Distribute an income")}</h2>
        <p className="text-xs text-zinc-500">{tr("When your salary arrives, split it across your pockets using the rules below. Each split is a transfer, so it is never counted as spending.")}</p>
        <form method="get" className="flex flex-col gap-2 rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
          <label className="flex flex-col text-xs">{tr("Which income")}<select className={inputClass} name="income" defaultValue={sp.income ?? ""}>
              <option value="" disabled>{tr("Choose…")}</option>
              {open.map((i) => <option key={i.id} value={i.id}>{i.occurred_on} · {i.merchant ?? "Income"} · {formatAmount(Number(i.amount))} · {label.get(i.account_id)}</option>)}
              <option value="manual">{tr("Enter an amount instead")}</option>
            </select>
          </label>
          <input className={inputClass} name="amount" placeholder={tr("Amount (only if entering manually)")} defaultValue={sp.amount ?? ""} inputMode="decimal" />
          <label className="flex flex-col text-xs">{tr("Date of the transfers")}<input className={inputClass} type="date" name="date" defaultValue={date} />
          </label>
          <SubmitButton className={`${btn} self-start`}>{tr("Preview")}</SubmitButton>
        </form>

        {preview && (
          <div className="rounded-md border border-zinc-300 p-3 text-sm dark:border-zinc-700">
            <p className="mb-2 font-medium">{tr("Income {amount} on {date}", { amount: formatAmount(income), date })}</p>
            <ul className="flex flex-col gap-1">
              {preview.items.map((i) => (
                <li key={i.rule.id} className="flex justify-between gap-2">
                  <span className="min-w-0 break-words">{i.rule.name} <span className="text-xs text-zinc-500">{label.get(i.rule.from_account_id)} → {label.get(i.rule.to_account_id)}</span></span>
                  <span className="shrink-0">{formatAmount(i.amount)}</span>
                </li>
              ))}
              {preview.items.length === 0 && <li className="text-zinc-500">{tr("No rule applies to this income.")}</li>}
            </ul>
            {preview.skipped.length > 0 && (
              <p className="mt-2 text-xs text-zinc-500">{tr("Skipped: {list}", { list: preview.skipped.map((s) => `${s.rule.name} (${tr(s.reason)})`).join("; ") })}</p>
            )}
            <p className="mt-2 flex justify-between border-t border-zinc-200 pt-2 dark:border-zinc-800">
              <span>{tr("Stays where it landed")}</span>
              <strong className={preview.left < 0 ? "text-red-700" : ""}>{formatAmount(preview.left)}</strong>
            </p>
            {preview.left < 0 ? (
              <p className="mt-2 text-xs text-red-700">{tr("The rules add up to more than this income. Lower a rule before distributing.")}</p>
            ) : preview.items.length > 0 && (
              <form action={runDistribution} className="mt-3">
                <input type="hidden" name="income" value={chosen ? chosen.id : "manual"} />
                <input type="hidden" name="amount" value={String(income / 100)} />
                <input type="hidden" name="date" value={date} />
                <SubmitButton className="rounded-md bg-zinc-900 px-3 py-1 text-sm text-white dark:bg-white dark:text-zinc-900" pendingText="Creating transfers…">
                  {tr("Create {n} transfer(s)", { n: preview.items.length })}
                </SubmitButton>
              </form>
            )}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">{tr("Rules")}</h2>
        <ul className="flex flex-col gap-2">
          {rules.map((r) => (
            <li key={r.id} className="rounded-md border border-zinc-300 p-3 text-sm dark:border-zinc-700">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{r.name}</span>
                <span>{r.kind === "fixed" ? formatAmount(r.amount ?? 0) : r.kind === "percent" ? `${r.percent}%` : budgetName(r.budget_id ?? "")}</span>
              </div>
              <p className="text-xs text-zinc-500">{label.get(r.from_account_id)} → {label.get(r.to_account_id)}</p>
              <details className="mt-2">
                <summary className="cursor-pointer text-xs underline">{tr("edit")}</summary>
                <div className="mt-2 flex flex-col gap-2 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
                  <form action={updateRule} className="flex flex-col gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    {ruleFields(r)}
                    <SubmitButton className={`${btn} self-start`}>{tr("Save")}</SubmitButton>
                  </form>
                  <details>
                    <summary className="cursor-pointer text-xs text-red-600 underline">{tr("Delete")}</summary>
                    <form action={deleteRule} className="mt-1">
                      <input type="hidden" name="id" value={r.id} />
                      <p className="mb-1 text-xs">{tr("Delete the rule {name}? Transfers already made stay.", { name: r.name })}</p>
                      <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-xs text-white">{tr("Yes, delete")}</SubmitButton>
                    </form>
                  </details>
                </div>
              </details>
            </li>
          ))}
          {rules.length === 0 && <li className="text-sm text-zinc-500">{tr("No rules yet.")}</li>}
        </ul>
        <form action={addRule} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
          <h3 className="font-medium">{tr("Add rule")}</h3>
          {ruleFields()}
          <SubmitButton className={`${btn} self-start`}>{tr("Add rule")}</SubmitButton>
        </form>
      </section>

      <section>
        <h2 className="mb-2 font-medium">{tr("Past distributions")}</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {(runs ?? []).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{tr("{date} · income {amount} · {n} transfer(s)", { date: r.run_on, amount: formatAmount(Number(r.amount)), n: String((r.summary as { transfers?: number } | null)?.transfers ?? "") })}</span>
              <details>
                <summary className="cursor-pointer text-xs underline">{tr("Forget")}</summary>
                <form action={forgetRun} className="mt-1">
                  <input type="hidden" name="id" value={r.id} />
                  <p className="mb-1 max-w-xs text-xs">{tr("Lets this income be distributed again. The transfers already made are not removed; delete them on the Transactions page if needed.")}</p>
                  <SubmitButton className={btn}>{tr("Forget this run")}</SubmitButton>
                </form>
              </details>
            </li>
          ))}
          {(runs ?? []).length === 0 && <li className="text-zinc-500">{tr("None yet.")}</li>}
        </ul>
      </section>
    </main>
  );
}
