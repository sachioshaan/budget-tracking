import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatAmount } from "@/lib/money";
import { accountLabelMap, accountLabels } from "@/lib/ledger";
import { budgetPeriod, today } from "@/lib/period";
import { buttonClass, inputClass } from "@/lib/form";
import { addTransaction, addTransfer } from "./actions";
import { applyFilters, resolveFilters, tagTransactionIds, type RawParams } from "./filters";

const PAGE_SIZE = 50;

type Row = {
  id: string; occurred_on: string; amount: number; kind: string;
  merchant: string | null; notes: string | null; transfer_id: string | null;
  account_id: string; category: { name: string } | null;
  transaction_tags: { tags: { name: string } | null }[];
};

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<RawParams>;
}) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : undefined;
  const supabase = await createClient();
  const { data: household } = await supabase
    .from("households").select("month_start_day").limit(1).single();
  if (!household) return <main className="p-6">Create a household first.</main>;

  const f = resolveFilters(sp, household.month_start_day);
  const [{ data: accounts }, { data: categories }, { data: tags }] = await Promise.all([
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
    supabase.from("categories").select("id,name,kind").eq("archived", false).order("name"),
    supabase.from("tags").select("id,name").order("name"),
  ]);
  const accountOptions = accountLabels(accounts ?? []);
  const accountName = accountLabelMap(accounts ?? []);
  const tagIds = f.tag ? await tagTransactionIds(supabase, f.tag) : undefined;

  const select =
    "id,occurred_on,amount,kind,merchant,notes,transfer_id,account_id,category:categories(name),transaction_tags(tags(name))";
  const from = (f.page - 1) * PAGE_SIZE;
  const [{ data: rows, count }, { data: sums }] = await Promise.all([
    applyFilters(supabase.from("transactions").select(select, { count: "exact" }), f, tagIds)
      .order("occurred_on", { ascending: false }).order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1),
    applyFilters(supabase.from("transactions").select("amount,kind"), f, tagIds).range(0, 9999),
  ]);

  let income = 0, expense = 0;
  for (const s of sums ?? []) {
    if (s.kind === "income") income += Number(s.amount);
    if (s.kind === "expense") expense += -Number(s.amount);
  }
  const period = budgetPeriod(today(), household.month_start_day);
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const qs = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "error") p.set(k, v);
    for (const [k, v] of Object.entries(over)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    return p.toString();
  };

  const expenseCats = (categories ?? []).filter((c) => c.kind === "expense");
  const incomeCats = (categories ?? []).filter((c) => c.kind === "income");
  const categorySelect = () => (
    <select className={inputClass} name="category_id" defaultValue="">
      <option value="">No category</option>
      <optgroup label="Expense">{expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
      <optgroup label="Income">{incomeCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
    </select>
  );
  const accountSelect = (name: string) => (
    <select className={inputClass} name={name} required defaultValue="">
      <option value="" disabled>Account</option>
      {accountOptions.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
    </select>
  );

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <Link href="/" className="text-sm underline">Home</Link>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <section className="grid gap-4 sm:grid-cols-2">
        <form action={addTransaction} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
          <h2 className="font-medium">Add income or expense</h2>
          <div className="flex gap-4 text-sm">
            <label><input type="radio" name="kind" value="expense" defaultChecked /> Expense</label>
            <label><input type="radio" name="kind" value="income" /> Income</label>
          </div>
          <input className={inputClass} name="amount" placeholder="Amount (e.g. 25.000)" inputMode="decimal" required />
          {accountSelect("account_id")}
          {categorySelect()}
          <input className={inputClass} name="merchant" placeholder="Merchant or payee" />
          <input className={inputClass} type="date" name="date" defaultValue={today()} required />
          <input className={inputClass} name="notes" placeholder="Notes" />
          <input className={inputClass} name="tags" placeholder="Tags, comma separated" list="tag-list" />
          <datalist id="tag-list">{(tags ?? []).map((t) => <option key={t.id} value={t.name} />)}</datalist>
          <button className={`${buttonClass} self-start`}>Add</button>
        </form>

        <form action={addTransfer} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
          <h2 className="font-medium">Transfer between accounts</h2>
          {accountSelect("from_id")}
          {accountSelect("to_id")}
          <input className={inputClass} name="amount" placeholder="Amount" inputMode="decimal" required />
          <input className={inputClass} name="fee" placeholder="Fee, if any (e.g. 2.500)" inputMode="decimal" />
          <input className={inputClass} type="date" name="date" defaultValue={today()} required />
          <input className={inputClass} name="notes" placeholder="Notes" />
          <p className="text-xs text-zinc-500">Not counted as income or spending. A fee is saved as a separate expense.</p>
          <button className={`${buttonClass} self-start`}>Transfer</button>
        </form>
      </section>

      <form method="get" className="grid gap-2 rounded-md border border-zinc-300 p-4 text-sm sm:grid-cols-3 dark:border-zinc-700">
        <label className="flex flex-col text-xs">From
          <input className={inputClass} type="date" name="from" defaultValue={f.from ?? ""} />
        </label>
        <label className="flex flex-col text-xs">To
          <input className={inputClass} type="date" name="to" defaultValue={f.to ?? ""} />
        </label>
        <label className="flex flex-col text-xs">Search
          <input className={inputClass} name="q" defaultValue={f.q ?? ""} placeholder="Merchant or notes" />
        </label>
        <label className="flex flex-col text-xs">Account
          <select className={inputClass} name="account" defaultValue={f.account ?? ""}>
            <option value="">All</option>
            {accountOptions.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs">Category
          <select className={inputClass} name="category" defaultValue={f.category ?? ""}>
            <option value="">All</option>
            {(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs">Tag
          <select className={inputClass} name="tag" defaultValue={f.tag ?? ""}>
            <option value="">All</option>
            {(tags ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs">Type
          <select className={inputClass} name="kind" defaultValue={f.kind ?? ""}>
            <option value="">All</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="transfer">Transfer</option>
          </select>
        </label>
        <label className="flex flex-col text-xs">Min amount
          <input className={inputClass} name="min" defaultValue={f.min !== undefined ? f.min / 100 : ""} />
        </label>
        <label className="flex flex-col text-xs">Max amount
          <input className={inputClass} name="max" defaultValue={f.max !== undefined ? f.max / 100 : ""} />
        </label>
        <div className="flex items-center gap-3 sm:col-span-3">
          <button className={buttonClass}>Apply filters</button>
          <Link className="text-xs underline" href="/transactions">This budget period ({period.label})</Link>
          <Link className="text-xs underline" href="/transactions?all=1">All time</Link>
          <a className="ml-auto text-xs underline" href={`/transactions/export?${qs({ page: "" })}`}>Export CSV</a>
        </div>
      </form>

      <section className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">Income<br /><strong className="text-green-700">{formatAmount(income)}</strong></div>
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">Spending<br /><strong className="text-red-700">{formatAmount(expense)}</strong></div>
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">Net<br /><strong>{formatAmount(income - expense)}</strong></div>
      </section>

      <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
        {((rows ?? []) as unknown as Row[]).map((t) => {
          const tagNames = t.transaction_tags.map((x) => x.tags?.name).filter(Boolean);
          return (
            <li key={t.id}>
              <Link href={`/transactions/${t.id}`} className="flex items-start justify-between gap-3 py-2 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900">
                <span className="flex min-w-0 flex-col break-words">
                  <span>{t.kind === "transfer" ? (t.notes || "Transfer") : (t.merchant || t.category?.name || "Transaction")}</span>
                  <span className="text-xs text-zinc-500">
                    {t.occurred_on} · {accountName.get(t.account_id)}
                    {t.kind === "transfer" ? " · transfer" : t.category ? ` · ${t.category.name}` : " · uncategorized"}
                    {tagNames.length ? ` · ${tagNames.map((n) => `#${n}`).join(" ")}` : ""}
                  </span>
                </span>
                <span className={`shrink-0 ${t.kind === "income" ? "text-green-700" : t.kind === "expense" ? "text-red-700" : "text-zinc-600"}`}>
                  {formatAmount(Number(t.amount))}
                </span>
              </Link>
            </li>
          );
        })}
        {(rows ?? []).length === 0 && <li className="py-6 text-center text-sm text-zinc-500">No transactions match.</li>}
      </ul>

      <nav className="flex items-center justify-between text-sm">
        {f.page > 1 ? <Link className="underline" href={`/transactions?${qs({ page: String(f.page - 1) })}`}>Newer</Link> : <span />}
        <span className="text-xs text-zinc-500">Page {f.page} of {pages} · {total} transactions</span>
        {f.page < pages ? <Link className="underline" href={`/transactions?${qs({ page: String(f.page + 1) })}`}>Older</Link> : <span />}
      </nav>
    </main>
  );
}
