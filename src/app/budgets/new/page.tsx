import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SegmentedTabs } from "@/components/segmented-tabs";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { budgetPeriod, today } from "@/lib/period";
import { addBudget } from "../actions";
import { BudgetFields } from "../budget-fields";

type SP = { type?: string; error?: string };
const TYPES = ["recurring_fixed", "recurring_variable", "one_time"] as const;

export default async function NewBudgetPage({ searchParams }: { searchParams: Promise<SP> }) {
  const tr = await getT();
  const sp = await searchParams;
  const type = TYPES.find((t) => t === sp.type) ?? "recurring_fixed";
  const supabase = await createClient();
  const [{ data: cats }, { data: hh }] = await Promise.all([
    supabase.from("categories").select("id,name").eq("kind", "expense").eq("archived", false).order("name"),
    supabase.from("households").select("month_start_day").limit(1).single(),
  ]);
  const start = hh ? budgetPeriod(today(), hh.month_start_day).start : today();
  const hint = {
    recurring_fixed: tr("The same limit every budget month, for example rent or a subscription."),
    recurring_variable: tr("A default limit you can change for any single budget month, for example groceries or electricity."),
    one_time: tr("A total for a trip or an event between two dates."),
  }[type];

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add budget")}</h1>
        <Link href="/budgets" className="text-sm underline">{tr("Back to budgets")}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}

      <SegmentedTabs
        label={tr("Budget type")}
        tabs={[
          { href: "/budgets/new?type=recurring_fixed", label: tr("Fixed"), active: type === "recurring_fixed" },
          { href: "/budgets/new?type=recurring_variable", label: tr("Variable"), active: type === "recurring_variable" },
          { href: "/budgets/new?type=one_time", label: tr("One-time"), active: type === "one_time" },
        ]}
      />
      <p className="text-xs text-zinc-500">{hint}</p>

      <form action={addBudget} className="flex flex-col gap-3">
        <input type="hidden" name="return_to" value="/budgets" />
        <input type="hidden" name="error_to" value={`/budgets/new?type=${type}`} />
        <BudgetFields categories={cats ?? []} defaultStart={start} fixedType={type} />
        <p className="text-xs text-zinc-500">{tr("A category can have one open-ended recurring budget.")}</p>
        <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save budget")}</SubmitButton>
      </form>
    </main>
  );
}
