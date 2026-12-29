import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SegmentedTabs } from "@/components/segmented-tabs";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/lib/form";
import { accountGroups } from "@/lib/ledger";
import { getT } from "@/lib/i18n/server";
import { addGoal } from "../actions";
import { GoalFields } from "../goal-fields";

type SP = { type?: string; error?: string };

export default async function NewGoalPage({ searchParams }: { searchParams: Promise<SP> }) {
  const tr = await getT();
  const sp = await searchParams;
  const mode = sp.type === "manual" ? "manual" : "linked";
  const supabase = await createClient();
  const { data: accounts } = await supabase.from("accounts").select("id,name,parent_id").eq("archived", false);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add goal")}</h1>
        <Link href="/goals" className="text-sm underline">{tr("Back to goals")}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}

      <SegmentedTabs
        label={tr("How to track it")}
        tabs={[
          { href: "/goals/new?type=linked", label: tr("Follow an account"), active: mode === "linked" },
          { href: "/goals/new?type=manual", label: tr("I enter the amount"), active: mode === "manual" },
        ]}
      />
      <p className="text-xs text-zinc-500">
        {mode === "linked"
          ? tr("Progress follows the balance of the account or pocket where you keep this money.")
          : tr("You update the saved amount yourself whenever you add to it.")}
      </p>

      <form action={addGoal} className="flex flex-col gap-3">
        <input type="hidden" name="return_to" value="/goals" />
        <input type="hidden" name="error_to" value={`/goals/new?type=${mode}`} />
        <GoalFields groups={accountGroups(accounts ?? [])} mode={mode} />
        <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save goal")}</SubmitButton>
      </form>
    </main>
  );
}
