import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { accountLabelMap, accountLabels } from "@/lib/ledger";
import { buttonClass, inputClass } from "@/lib/form";
import { deleteTransaction, updateTransaction } from "../actions";

export default async function TransactionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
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
        <Link href="/transactions" className="text-sm underline">Back</Link>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {isTransfer && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Linked with {counterpart ?? "another account"}. Editing or deleting changes both sides.
        </p>
      )}

      <form action={updateTransaction} className="flex flex-col gap-2">
        <input type="hidden" name="id" value={t.id} />
        {!isTransfer && (
          <div className="flex gap-4 text-sm">
            <label><input type="radio" name="kind" value="expense" defaultChecked={t.kind === "expense"} /> Expense</label>
            <label><input type="radio" name="kind" value="income" defaultChecked={t.kind === "income"} /> Income</label>
          </div>
        )}
        <label className="flex flex-col text-xs">Amount
          <input className={inputClass} name="amount" defaultValue={Math.abs(Number(t.amount)) / 100} required inputMode="decimal" />
        </label>
        <label className="flex flex-col text-xs">Date
          <input className={inputClass} type="date" name="date" defaultValue={t.occurred_on} required />
        </label>
        {!isTransfer && (
          <>
            <label className="flex flex-col text-xs">Account
              <select className={inputClass} name="account_id" defaultValue={t.account_id} required>
                {accountLabels(accounts ?? []).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col text-xs">Category
              <select className={inputClass} name="category_id" defaultValue={t.category_id ?? ""}>
                <option value="">No category</option>
                {(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.kind})</option>)}
              </select>
            </label>
            <label className="flex flex-col text-xs">Merchant
              <input className={inputClass} name="merchant" defaultValue={t.merchant ?? ""} />
            </label>
            <label className="flex flex-col text-xs">Tags
              <input className={inputClass} name="tags" defaultValue={tagNames} placeholder="Comma separated" />
            </label>
          </>
        )}
        <label className="flex flex-col text-xs">Notes
          <input className={inputClass} name="notes" defaultValue={t.notes ?? ""} />
        </label>
        <button className={`${buttonClass} self-start`}>Save</button>
      </form>

      <details>
        <summary className="cursor-pointer text-sm text-red-600 underline">Delete</summary>
        <form action={deleteTransaction} className="mt-2">
          <input type="hidden" name="id" value={t.id} />
          <p className="mb-2 text-sm">Delete this {isTransfer ? "transfer (both sides)" : "transaction"}? Account balances will change.</p>
          <button className="rounded-md bg-red-600 px-3 py-1 text-sm text-white">Yes, delete</button>
        </form>
      </details>
    </main>
  );
}
