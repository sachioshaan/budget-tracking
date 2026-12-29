import { SubmitButton } from "@/components/submit-button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { accountGroups, accountLabelMap } from "@/lib/ledger";
import { AccountField } from "@/components/account-field";
import { KindCategory } from "@/components/kind-category";
import { buttonClass, inputClass } from "@/lib/form";
import { deleteTransaction, updateTransaction } from "../actions";
import { getT } from "@/lib/i18n/server";

export default async function TransactionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const tr = await getT();
  const { id } = await params;
  const { error } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: t } = await supabase
    .from("transactions")
    .select("id,occurred_on,amount,kind,account_id,category_id,merchant,notes,transfer_id,transaction_tags(tags(name))")
    .eq("id", id).maybeSingle();
  if (!t) notFound();

  const [{ data: accounts }, { data: categories }] = await Promise.all([
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
    supabase.from("categories").select("id,name,kind").eq("archived", false).order("name"),
  ]);
  const isTransfer = t.kind === "transfer";
  let counterpart: string | null = null;
  if (isTransfer) {
    const { data: other } = await supabase
      .from("transactions").select("account_id")
      .eq("transfer_id", t.transfer_id).neq("id", t.id).maybeSingle();
    counterpart = other ? (accountLabelMap(accounts ?? []).get(other.account_id) ?? null) : null;
  }
  const tagNames = ((t.transaction_tags ?? []) as unknown as { tags: { name: string } | null }[])
    .map((x) => x.tags?.name).filter(Boolean).join(", ");

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{isTransfer ? "Transfer" : "Transaction"}</h1>
        <Link href="/transactions" className="text-sm underline">{tr("Back")}</Link>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}
      {isTransfer && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {tr("Linked with {account}. Editing or deleting changes both sides.", { account: counterpart ?? tr("another account") })}
        </p>
      )}

      <form action={updateTransaction} className="flex flex-col gap-2">
        <input type="hidden" name="id" value={t.id} />
        <label className="flex flex-col text-xs">{tr("Amount")}<input className={inputClass} name="amount" defaultValue={Math.abs(Number(t.amount)) / 100} required inputMode="decimal" />
        </label>
        <label className="flex flex-col text-xs">{tr("Date")}<input className={inputClass} type="date" name="date" defaultValue={t.occurred_on} required />
        </label>
        {!isTransfer && (
          <>
            <KindCategory
              categories={categories ?? []}
              defaultKind={t.kind === "income" ? "income" : "expense"}
              defaultCategoryId={t.category_id ?? ""}
            />
            <label className="flex flex-col text-xs">{tr("Account")}<AccountField name="account_id" options={accountGroups(accounts ?? [])} defaultValue={t.account_id} required />
            </label>
            <label className="flex flex-col text-xs">{tr("Merchant")}<input className={inputClass} name="merchant" defaultValue={t.merchant ?? ""} />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" name="remember_rule" />  {tr("Always use this category for this merchant (adds a category rule)")}</label>
            <label className="flex flex-col text-xs">{tr("Tags")}<input className={inputClass} name="tags" defaultValue={tagNames} placeholder={tr("Comma separated")} />
            </label>
          </>
        )}
        <label className="flex flex-col text-xs">{tr("Notes")}<input className={inputClass} name="notes" defaultValue={t.notes ?? ""} />
        </label>
        <SubmitButton className={`${buttonClass} self-start`}>{tr("Save")}</SubmitButton>
      </form>

      <details>
        <summary className="cursor-pointer text-sm text-red-600 underline">{tr("Delete")}</summary>
        <form action={deleteTransaction} className="mt-2">
          <input type="hidden" name="id" value={t.id} />
          <p className="mb-2 text-sm">{isTransfer ? tr("Delete this transfer (both sides)? Account balances will change.") : tr("Delete this transaction? Account balances will change.")}</p>
          <SubmitButton className="rounded-md bg-red-600 px-3 py-1 text-sm text-white">{tr("Yes, delete")}</SubmitButton>
        </form>
      </details>
    </main>
  );
}
