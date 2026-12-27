import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatAmount } from "@/lib/money";
import { accountGroups, accountLabelMap } from "@/lib/ledger";
import { today } from "@/lib/period";
import { inputClass } from "@/lib/form";
import { loadGoals, type GoalView } from "@/lib/goal-data";
import { AccountField } from "@/components/account-field";
import { ProgressBar } from "@/components/progress-bar";
import { SubmitButton } from "@/components/submit-button";
import { addGoal, deleteGoal, updateGoal } from "./actions";

const btn = "rounded-md border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700";

function statusText(g: GoalView) {
  const f = g.forecast;
  switch (f.status) {
    case "done": return <span className="text-green-700">Goal reached</span>;
    case "on_track": return <span className="text-green-700">On track: reached around {f.projectedDate}</span>;
    case "behind": return <span className="text-amber-700">Behind: at this pace around {f.projectedDate}{f.requiredPerMonth ? `; add ${formatAmount(f.requiredPerMonth)} a month to make it` : ""}</span>;
    case "no_deadline": return <span>At this pace reached around {f.projectedDate}</span>;
    default: return <span className="text-zinc-500">No savings pace yet. Set a monthly plan or move money into the linked account.{f.requiredPerMonth ? ` To meet the date you would need ${formatAmount(f.requiredPerMonth)} a month.` : ""}</span>;
  }
}

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const now = today();
  const [goals, { data: accounts }] = await Promise.all([
    loadGoals(supabase, now),
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
  ]);
  const groups = accountGroups(accounts ?? []);
  const label = accountLabelMap(accounts ?? []);

  const fields = (g?: GoalView) => (
    <>
      <label className="flex flex-col text-xs">Name
        <input className={inputClass} name="name" defaultValue={g?.name} placeholder="e.g. Emergency fund, Bali trip" required />
      </label>
      <label className="flex flex-col text-xs">Target amount
        <input className={inputClass} name="target_amount" defaultValue={g ? g.target_amount / 100 : ""} inputMode="decimal" required />
      </label>
      <label className="flex flex-col text-xs">Target date (optional)
        <input className={inputClass} type="date" name="target_date" defaultValue={g?.target_date ?? ""} />
      </label>
      <label className="flex flex-col text-xs">Where the money is kept (progress follows its balance)
        <AccountField name="account_id" options={groups} defaultValue={g?.account_id ?? ""} allowNew={false} allLabel="Not linked: I enter the saved amount" />
      </label>
      <label className="flex flex-col text-xs">Saved so far (only if not linked)
        <input className={inputClass} name="saved_amount" defaultValue={g ? g.saved_amount / 100 : ""} inputMode="decimal" />
      </label>
      <label className="flex flex-col text-xs">Planned per month (optional, used for the forecast)
        <input className={inputClass} name="monthly_plan" defaultValue={g?.monthly_plan ? g.monthly_plan / 100 : ""} inputMode="decimal" />
      </label>
      <label className="flex flex-col text-xs">Notes
        <input className={inputClass} name="notes" defaultValue={g?.notes ?? ""} />
      </label>
    </>
  );

  const active = goals.filter((g) => !g.archived), archived = goals.filter((g) => g.archived);
  const card = (g: GoalView) => (
    <li key={g.id} className={`rounded-md border border-zinc-300 p-3 dark:border-zinc-700 ${g.archived ? "opacity-60" : ""}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="min-w-0 break-words font-medium">{g.name}</h2>
        <span className="shrink-0 text-sm">{formatAmount(g.current)} / {formatAmount(g.target_amount)}</span>
      </div>
      <div className="my-2"><ProgressBar pct={g.forecast.pct} label={`${g.name} progress`} /></div>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">
        {Math.round(g.forecast.pct)}%{g.target_date ? ` · target ${g.target_date}` : ""}{g.account_id ? ` · in ${label.get(g.account_id)}` : ""}
      </p>
      <p className="mt-1 text-xs">{statusText(g)}</p>
      <p className="text-xs text-zinc-500">
        {g.rateSource === "plan" && `Forecast uses your plan of ${formatAmount(g.rate)} a month.`}
        {g.rateSource === "history" && `Forecast uses what went in over the last 3 months: ${formatAmount(g.rate)} a month.`}
        {g.rateSource === "none" && g.observedRate !== null && `Over the last 3 months the net change was ${formatAmount(g.observedRate)} a month.`}
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs underline">edit</summary>
        <div className="mt-2 flex flex-col gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
          <form action={updateGoal} className="flex flex-col gap-2">
            <input type="hidden" name="id" value={g.id} />
            {fields(g)}
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="archived" defaultChecked={g.archived} /> Archived (hide from the dashboard)</label>
            <SubmitButton className={`${btn} self-start`}>Save</SubmitButton>
          </form>
          <details>
            <summary className="cursor-pointer text-xs text-red-600 underline">Delete</summary>
            <form action={deleteGoal} className="mt-1">
              <input type="hidden" name="id" value={g.id} />
              <p className="mb-1 text-xs">Delete the goal {g.name}? Your accounts and transactions are not affected.</p>
              <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-xs text-white">Yes, delete</SubmitButton>
            </form>
          </details>
        </div>
      </details>
    </li>
  );

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Savings goals</h1>
        <Link href="/" className="text-sm underline">Home</Link>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <ul className="flex flex-col gap-3">
        {active.map(card)}
        {active.length === 0 && <li className="text-sm text-zinc-500">No goals yet. Add one below.</li>}
      </ul>
      <form action={addGoal} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
        <h2 className="font-medium">Add goal</h2>
        {fields()}
        <SubmitButton className={`${btn} self-start`}>Add goal</SubmitButton>
      </form>
      {archived.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-medium">Archived</h2>
          <ul className="flex flex-col gap-3">{archived.map(card)}</ul>
        </section>
      )}
    </main>
  );
}
