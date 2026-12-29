import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatAmount } from "@/lib/money";
import { accountGroups, accountLabelMap } from "@/lib/ledger";
import { today } from "@/lib/period";
import { describeSchedule, dueOccurrences, nextDue, type Frequency } from "@/lib/recurring";
import { postDueRecurring } from "@/lib/auto-post";
import { RecurringFields } from "@/components/recurring-fields";
import { SubmitButton } from "@/components/submit-button";
import { addRecurring, deleteRecurring, settleRecurring, updateRecurring } from "./actions";
import { getT } from "@/lib/i18n/server";

const btn = "rounded-md border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700";

type Rule = {
  id: string; name: string; kind: string; amount: number; account_id: string; to_account_id: string | null;
  category_id: string | null; merchant: string | null; notes: string | null; frequency: Frequency; every: number;
  start_on: string; ends_on: string | null; next_index: number; auto_post: boolean; active: boolean;
};

export default async function RecurringPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tr = await getT();
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: hh } = await supabase.from("households").select("id").limit(1).maybeSingle();
  if (!hh) return <main className="p-6">{tr("Create a household first.")}</main>;
  const now = today();
  const posted = await postDueRecurring(supabase, hh.id, now);

  const [{ data: rulesData }, { data: accounts }, { data: categories }] = await Promise.all([
    supabase.from("recurring_rules").select("*").order("name"),
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
    supabase.from("categories").select("id,name,kind").eq("archived", false).order("name"),
  ]);
  const rules = (rulesData ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as Rule[];
  const groups = accountGroups(accounts ?? []);
  const label = accountLabelMap(accounts ?? []);
  const due = rules.filter((r) => r.active && !r.auto_post).flatMap((r) => (dueOccurrences(r, now, 1).length ? [{ r, date: dueOccurrences(r, now, 1)[0], more: dueOccurrences(r, now).length - 1 }] : []));

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Recurring")}</h1>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}
      {posted > 0 && <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">Added {posted} automatic entr{posted === 1 ? "y" : "ies"} that were due. <Link className="underline" href="/transactions">{tr("See transactions")}</Link></p>}

      {due.length > 0 && (
        <section className="rounded-md border border-amber-400 bg-amber-50 p-3 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <h2 className="mb-2 font-medium">{tr("Due now")}</h2>
          <ul className="flex flex-col gap-3">
            {due.map(({ r, date, more }) => (
              <li key={r.id} className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between gap-2">
                  <span>{r.name} · {date}{more > 0 ? ` (${tr("+{n} more after this", { n: more })})` : ""}</span>
                  <span className="shrink-0">{formatAmount(r.amount)}</span>
                </div>
                <form action={settleRecurring} className="flex gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <SubmitButton name="action" value="post" className={btn}>{tr("Add it")}</SubmitButton>
                  <SubmitButton name="action" value="skip" className={btn}>{tr("Skip this one")}</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ul className="flex flex-col gap-3">
        {rules.map((r) => {
          const nd = nextDue(r);
          return (
            <li key={r.id} className={`rounded-md border border-zinc-300 p-3 dark:border-zinc-700 ${r.active ? "" : "opacity-60"}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="min-w-0 break-words font-medium">{r.name}</h2>
                <span className={`shrink-0 ${r.kind === "income" ? "text-green-700" : r.kind === "expense" ? "text-red-700" : ""}`}>{formatAmount(r.amount)}</span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                {describeSchedule(r.start_on, r.frequency, r.every, tr)} · {r.kind === "transfer" ? `${label.get(r.account_id)} → ${label.get(r.to_account_id ?? "")}` : label.get(r.account_id)}
                {" · "}{r.auto_post ? "added automatically" : "you confirm each one"}
                {!r.active ? " · paused" : nd ? ` · next ${nd}` : " · finished"}
              </p>
              <details className="mt-2">
                <summary className="cursor-pointer text-xs underline">{tr("edit")}</summary>
                <div className="mt-2 flex flex-col gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
                  <form action={updateRecurring} className="flex flex-col gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <RecurringFields groups={groups} categories={categories ?? []} today={now} showActive defaults={r} />
                    <p className="text-xs text-zinc-500">{tr("Changing the schedule restarts it from today; entries already added are kept.")}</p>
                    <SubmitButton className={`${btn} self-start`}>{tr("Save")}</SubmitButton>
                  </form>
                  <details>
                    <summary className="cursor-pointer text-xs text-red-600 underline">{tr("Delete")}</summary>
                    <form action={deleteRecurring} className="mt-1">
                      <input type="hidden" name="id" value={r.id} />
                      <p className="mb-1 text-xs">{tr("Delete {name}? Entries it already added stay in your transactions.", { name: r.name })}</p>
                      <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-xs text-white">{tr("Yes, delete")}</SubmitButton>
                    </form>
                  </details>
                </div>
              </details>
            </li>
          );
        })}
        {rules.length === 0 && <li className="text-sm text-zinc-500">{tr("Nothing recurring yet. Add rent, subscriptions, salary or a monthly saving below.")}</li>}
      </ul>

      <form action={addRecurring} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
        <h2 className="font-medium">{tr("Add recurring item")}</h2>
        <RecurringFields groups={groups} categories={categories ?? []} today={now} />
        <p className="text-xs text-zinc-500">
          {tr("Automatic items are added when someone opens the app on or after the due date, including any days missed. When you later import the bank statement, the statement line is matched with the entry instead of duplicating it.")}</p>
        <SubmitButton className={`${btn} self-start`}>{tr("Add")}</SubmitButton>
      </form>
    </main>
  );
}
