import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SegmentedTabs } from "@/components/segmented-tabs";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/lib/form";
import { accountGroups } from "@/lib/ledger";
import { getT } from "@/lib/i18n/server";
import { addRule } from "../actions";
import { AllocationRuleFields } from "../rule-fields";

type Kind = "fixed" | "percent" | "budget";

export default async function NewAllocationRulePage({ searchParams }: { searchParams: Promise<{ type?: string; error?: string }> }) {
  const tr = await getT();
  const sp = await searchParams;
  const kind: Kind = sp.type === "percent" || sp.type === "budget" ? sp.type : "fixed";
  const supabase = await createClient();
  const [{ data: accounts }, { data: budgetsData }, { data: cats }] = await Promise.all([
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
    supabase.from("budgets").select("id,category_id,type"),
    supabase.from("categories").select("id,name"),
  ]);
  const catName = new Map((cats ?? []).map((c) => [c.id as string, c.name as string]));
  const budgets = (budgetsData ?? []).map((b) => ({
    id: b.id as string,
    label: `${catName.get(b.category_id) ?? tr("Budget")} (${tr(String(b.type).replace("_", " "))})`,
  }));
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add rule")}</h1>
        <Link href="/allocations" className="text-sm underline">{tr("Back to income distribution")}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}
      <SegmentedTabs
        label={tr("How much")}
        tabs={[
          { href: "/allocations/new?type=fixed", label: tr("A fixed amount"), active: kind === "fixed" },
          { href: "/allocations/new?type=percent", label: tr("A percent of the income"), active: kind === "percent" },
          { href: "/allocations/new?type=budget", label: tr("The amount of a budget for that period"), active: kind === "budget" },
        ]}
      />
      <form action={addRule} className="flex flex-col gap-3">
        <input type="hidden" name="return_to" value="/allocations" />
        <input type="hidden" name="error_to" value={`/allocations/new?type=${kind}`} />
        <AllocationRuleFields groups={accountGroups(accounts ?? [])} budgets={budgets} lockKind={kind} />
        <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save rule")}</SubmitButton>
      </form>
    </main>
  );
}
