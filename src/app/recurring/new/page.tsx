import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { RecurringFields } from "@/components/recurring-fields";
import { SegmentedTabs } from "@/components/segmented-tabs";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/lib/form";
import { accountGroups } from "@/lib/ledger";
import { getT } from "@/lib/i18n/server";
import { today } from "@/lib/period";
import { addRecurring } from "../actions";

type SP = { type?: string; error?: string };
const KINDS = ["expense", "income", "transfer"] as const;

export default async function NewRecurringPage({ searchParams }: { searchParams: Promise<SP> }) {
  const tr = await getT();
  const sp = await searchParams;
  const kind = KINDS.find((k) => k === sp.type) ?? "expense";
  const supabase = await createClient();
  const [{ data: accounts }, { data: categories }] = await Promise.all([
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
    supabase.from("categories").select("id,name,kind").eq("archived", false).order("name"),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add recurring item")}</h1>
        <Link href="/recurring" className="text-sm underline">{tr("Back to recurring")}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}

      <SegmentedTabs
        label={tr("What repeats")}
        tabs={[
          { href: "/recurring/new?type=expense", label: tr("Expense"), active: kind === "expense" },
          { href: "/recurring/new?type=income", label: tr("Income"), active: kind === "income" },
          { href: "/recurring/new?type=transfer", label: tr("Transfer"), active: kind === "transfer" },
        ]}
      />

      <form action={addRecurring} className="flex flex-col gap-3">
        <input type="hidden" name="return_to" value="/recurring" />
        <input type="hidden" name="error_to" value={`/recurring/new?type=${kind}`} />
        <RecurringFields key={kind} groups={accountGroups(accounts ?? [])} categories={categories ?? []} today={today()} lockKind={kind} />
        <p className="text-xs text-zinc-500">
          {tr("Automatic items are added when someone opens the app on or after the due date, including any days missed. When you later import the bank statement, the statement line is matched with the entry instead of duplicating it.")}
        </p>
        <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save recurring item")}</SubmitButton>
      </form>
    </main>
  );
}
