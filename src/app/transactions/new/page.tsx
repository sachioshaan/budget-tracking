import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { accountGroups } from "@/lib/ledger";
import { AccountField } from "@/components/account-field";
import { KindCategory } from "@/components/kind-category";
import { QuickAdd } from "@/components/quick-add";
import { SegmentedTabs } from "@/components/segmented-tabs";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass, inputClass } from "@/lib/form";
import { loadQuickAddData } from "@/lib/quick-add-data";
import { today } from "@/lib/period";
import { getT } from "@/lib/i18n/server";
import { addTransaction, addTransfer } from "../actions";

type SP = { type?: string; error?: string };

export default async function NewTransactionPage({ searchParams }: { searchParams: Promise<SP> }) {
  const tr = await getT();
  const sp = await searchParams;
  const type = sp.type === "entry" || sp.type === "transfer" ? sp.type : "quick";
  const supabase = await createClient();

  const [{ data: accounts }, { data: categories }, { data: tags }, quick] = await Promise.all([
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
    supabase.from("categories").select("id,name,kind").eq("archived", false).order("name"),
    supabase.from("tags").select("id,name").order("name"),
    loadQuickAddData(supabase),
  ]);
  const groups = accountGroups(accounts ?? []);
  const errorTo = `/transactions/new?type=${type}`;
  const hidden = (
    <>
      <input type="hidden" name="return_to" value="/transactions" />
      <input type="hidden" name="error_to" value={errorTo} />
    </>
  );

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add transaction")}</h1>
        <Link href="/transactions" className="text-sm underline">{tr("Back to transactions")}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}

      <SegmentedTabs
        label={tr("Transaction type")}
        tabs={[
          { href: "/transactions/new?type=quick", label: tr("Quick add"), active: type === "quick" },
          { href: "/transactions/new?type=entry", label: tr("Income / Expense"), active: type === "entry" },
          { href: "/transactions/new?type=transfer", label: tr("Transfer"), active: type === "transfer" },
        ]}
      />

      {type === "quick" && (
        <>
          <p className="text-xs text-zinc-500">{tr("Type one line and check the details before saving.")}</p>
          <QuickAdd data={quick} today={today()} returnTo="/transactions" errorTo={errorTo} autoFocus />
        </>
      )}

      {type === "entry" && (
        <form action={addTransaction} className="flex flex-col gap-3">
          {hidden}
          <input className={inputClass} name="amount" placeholder={tr("Amount (e.g. 25.000)")} inputMode="decimal" required autoFocus />
          <KindCategory categories={categories ?? []} />
          <AccountField name="account_id" options={groups} required />
          <input className={inputClass} name="merchant" placeholder={tr("Merchant or payee")} />
          <input className={inputClass} type="date" name="date" defaultValue={today()} required />
          <input className={inputClass} name="notes" placeholder={tr("Notes")} />
          <input className={inputClass} name="tags" placeholder={tr("Tags, comma separated")} list="tag-list" />
          <datalist id="tag-list">{(tags ?? []).map((t) => <option key={t.id} value={t.name} />)}</datalist>
          <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save transaction")}</SubmitButton>
        </form>
      )}

      {type === "transfer" && (
        <form action={addTransfer} className="flex flex-col gap-3">
          {hidden}
          <AccountField name="from_id" options={groups} placeholder={tr("From account")} required />
          <AccountField name="to_id" options={groups} placeholder={tr("To account")} required />
          <input className={inputClass} name="amount" placeholder={tr("Amount")} inputMode="decimal" required />
          <input className={inputClass} name="fee" placeholder={tr("Fee, if any (e.g. 2.500)")} inputMode="decimal" />
          <input className={inputClass} type="date" name="date" defaultValue={today()} required />
          <input className={inputClass} name="notes" placeholder={tr("Notes")} />
          <p className="text-xs text-zinc-500">{tr("Not counted as income or spending. A fee is saved as a separate expense.")}</p>
          <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save transfer")}</SubmitButton>
        </form>
      )}
    </main>
  );
}
