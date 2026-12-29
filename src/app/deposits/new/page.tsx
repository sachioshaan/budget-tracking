import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AccountField } from "@/components/account-field";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/lib/form";
import { accountGroups } from "@/lib/ledger";
import { getT } from "@/lib/i18n/server";
import { addDeposit } from "../actions";
import { DepositFields } from "../deposit-fields";

export default async function NewDepositPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tr = await getT();
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: accounts } = await supabase.from("accounts").select("id,name,parent_id").eq("archived", false).order("name");

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add deposit")}</h1>
        <Link href="/deposits" className="text-sm underline">{tr("Back to deposits")}</Link>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}
      <form action={addDeposit} className="flex flex-col gap-3">
        <input type="hidden" name="return_to" value="/deposits" />
        <input type="hidden" name="error_to" value="/deposits/new" />
        <label className="flex flex-col text-xs">{tr("Account")}<AccountField name="account_id" options={accountGroups(accounts ?? [])} placeholder={tr("Choose account")} required defaultType="deposit" />
        </label>
        <DepositFields />
        <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save deposit")}</SubmitButton>
      </form>
    </main>
  );
}
