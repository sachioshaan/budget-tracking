import { SubmitButton } from "@/components/submit-button";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatAmount } from "@/lib/money";
import { accountGroups, accountLabelMap } from "@/lib/ledger";
import { AccountField } from "@/components/account-field";
import { KindCategory } from "@/components/kind-category";
import { budgetPeriod, today } from "@/lib/period";
import { buttonClass, inputClass } from "@/lib/form";
import { addTransaction, addTransfer } from "./actions";
import { applyFilters, resolveFilters, tagJoin, type RawParams } from "./filters";
import { fetchAll } from "@/lib/fetch-all";
import { loadQuickAddData } from "@/lib/quick-add-data";
import { QuickAdd } from "@/components/quick-add";
import { getI18n } from "@/lib/i18n/server";
import { localizeMonths } from "@/lib/i18n/core";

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
  const { t: tr, locale } = await getI18n();
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : undefined;
  const supabase = await createClient();
  const { data: household } = await supabase
    .from("households").select("month_start_day").limit(1).single();
  if (!household) return <main className="p-6">{tr("Create a household first.")}</main>;

  const f = resolveFilters(sp, household.month_start_day);
  const [{ data: accounts }, { data: categories }, { data: tags }] = await Promise.all([
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
    supabase.from("categories").select("id,name,kind").eq("archived", false).order("name"),
    supabase.from("tags").select("id,name").order("name"),
  ]);
  const quick = await loadQuickAddData(supabase);
  const groups = accountGroups(accounts ?? []);
  const accountName = accountLabelMap(accounts ?? []);

  const select =
    "id,occurred_on,amount,kind,merchant,notes,transfer_id,account_id,category:categories(name),transaction_tags(tags(name))" + tagJoin(f);
  const from = (f.page - 1) * PAGE_SIZE;
  const [{ data: rows, count }, sums] = await Promise.all([
    applyFilters(supabase.from("transactions").select(select, { count: "exact" }), f)
      .order("occurred_on", { ascending: false }).order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1),
    fetchAll<{ amount: number; kind: string }>((a, b) =>
      applyFilters(supabase.from("transactions").select("amount,kind" + tagJoin(f)), f)
        .order("occurred_on").order("id").range(a, b)),
  ]);

  let income = 0, expense = 0;
  for (const s of sums) {
    if (s.kind === "income") income += Number(s.amount);
    if (s.kind === "expense") expense += -Number(s.amount);
  }
  const period = budgetPeriod(today(), household.month_start_day);
  const dayMs = 86_400_000;
  const shift = (d: string, n: number) => new Date(Date.parse(d) + n * dayMs).toISOString().slice(0, 10);
  const shown = f.from && f.to ? budgetPeriod(f.from, household.month_start_day) : null;
  const isWholePeriod = !!shown && shown.start === f.from && shown.end === f.to;
  const prevPeriod = isWholePeriod ? budgetPeriod(shift(f.from!, -1), household.month_start_day) : null;
  const nextPeriod = isWholePeriod ? budgetPeriod(shift(f.to!, 1), household.month_start_day) : null;
  let elsewhere = 0;
  if ((rows ?? []).length === 0 && !f.all) {
    const { count: c } = await supabase.from("transactions").select("id", { count: "exact", head: true });
    elsewhere = c ?? 0;
  }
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

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Transactions")}</h1>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}

      <QuickAdd data={quick} today={today()} />

      <section className="grid gap-4 sm:grid-cols-2">
        <form action={addTransaction} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
          <h2 className="font-medium">{tr("Add income or expense")}</h2>
          <input className={inputClass} name="amount" placeholder={tr("Amount (e.g. 25.000)")} inputMode="decimal" required />
          <KindCategory categories={categories ?? []} />
          <AccountField name="account_id" options={groups} required />
          <input className={inputClass} name="merchant" placeholder={tr("Merchant or payee")} />
          <input className={inputClass} type="date" name="date" defaultValue={today()} required />
          <input className={inputClass} name="notes" placeholder={tr("Notes")} />
          <input className={inputClass} name="tags" placeholder={tr("Tags, comma separated")} list="tag-list" />
          <datalist id="tag-list">{(tags ?? []).map((t) => <option key={t.id} value={t.name} />)}</datalist>
          <SubmitButton className={`${buttonClass} self-start`}>{tr("Add")}</SubmitButton>
        </form>

        <form action={addTransfer} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
          <h2 className="font-medium">{tr("Transfer between accounts")}</h2>
          <AccountField name="from_id" options={groups} placeholder={tr("From account")} required />
          <AccountField name="to_id" options={groups} placeholder={tr("To account")} required />
          <input className={inputClass} name="amount" placeholder={tr("Amount")} inputMode="decimal" required />
          <input className={inputClass} name="fee" placeholder={tr("Fee, if any (e.g. 2.500)")} inputMode="decimal" />
          <input className={inputClass} type="date" name="date" defaultValue={today()} required />
          <input className={inputClass} name="notes" placeholder={tr("Notes")} />
          <p className="text-xs text-zinc-500">{tr("Not counted as income or spending. A fee is saved as a separate expense.")}</p>
          <SubmitButton className={`${buttonClass} self-start`}>{tr("Transfer")}</SubmitButton>
        </form>
      </section>

      <form method="get" className="grid gap-2 rounded-md border border-zinc-300 p-4 text-sm sm:grid-cols-3 dark:border-zinc-700">
        <label className="flex flex-col text-xs">{tr("From")}<input className={inputClass} type="date" name="from" defaultValue={f.from ?? ""} />
        </label>
        <label className="flex flex-col text-xs">{tr("To")}<input className={inputClass} type="date" name="to" defaultValue={f.to ?? ""} />
        </label>
        <label className="flex flex-col text-xs">{tr("Search")}<input className={inputClass} name="q" defaultValue={f.q ?? ""} placeholder={tr("Merchant or notes")} />
        </label>
        <label className="flex flex-col text-xs">{tr("Account")}<AccountField name="account" options={groups} allowNew={false} allLabel="All" defaultValue={f.account ?? ""} />
        </label>
        <label className="flex flex-col text-xs">{tr("Category")}<select className={inputClass} name="category" defaultValue={f.category ?? ""}>
            <option value="">{tr("All")}</option>
            {(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs">{tr("Tag")}<select className={inputClass} name="tag" defaultValue={f.tag ?? ""}>
            <option value="">{tr("All")}</option>
            {(tags ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col text-xs">{tr("Type")}<select className={inputClass} name="kind" defaultValue={f.kind ?? ""}>
            <option value="">{tr("All")}</option>
            <option value="expense">{tr("Expense")}</option>
            <option value="income">{tr("Income")}</option>
            <option value="transfer">{tr("Transfer")}</option>
          </select>
        </label>
        <label className="flex flex-col text-xs">{tr("Min amount")}<input className={inputClass} name="min" defaultValue={f.min !== undefined ? f.min / 100 : ""} />
        </label>
        <label className="flex flex-col text-xs">{tr("Max amount")}<input className={inputClass} name="max" defaultValue={f.max !== undefined ? f.max / 100 : ""} />
        </label>
        <div className="flex items-center gap-3 sm:col-span-3">
          <SubmitButton className={buttonClass}>{tr("Apply filters")}</SubmitButton>
          <Link className="text-xs underline" href="/transactions">{tr("This budget period ({period})", { period: localizeMonths(period.label, locale) })}</Link>
          <Link className="text-xs underline" href="/transactions?all=1">{tr("All time")}</Link>
          <a className="ml-auto text-xs underline" href={`/transactions/export?${qs({ page: "" })}`}>{tr("Export CSV")}</a>
        </div>
      </form>

      <div className="flex items-center justify-between text-sm">
        {prevPeriod ? <Link className="underline" href={`/transactions?from=${prevPeriod.start}&to=${prevPeriod.end}`}>‹ {localizeMonths(prevPeriod.label, locale)}</Link> : <span />}
        <span className="font-medium">
          {f.all ? tr("All time") : isWholePeriod ? localizeMonths(shown!.label, locale) : tr("{from} to {to}", { from: f.from ?? "…", to: f.to ?? "…" })}
          <span className="block text-center text-xs font-normal text-zinc-500">{f.all ? "" : `${f.from ?? ""} – ${f.to ?? ""}`}</span>
        </span>
        {nextPeriod ? <Link className="underline" href={`/transactions?from=${nextPeriod.start}&to=${nextPeriod.end}`}>{localizeMonths(nextPeriod.label, locale)} ›</Link> : <span />}
      </div>

      <section className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">{tr("Income")}<br /><strong className="text-green-700">{formatAmount(income)}</strong></div>
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">{tr("Spending")}<br /><strong className="text-red-700">{formatAmount(expense)}</strong></div>
        <div className="rounded-md bg-zinc-50 p-2 dark:bg-zinc-900">{tr("Net")}<br /><strong>{formatAmount(income - expense)}</strong></div>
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
        {(rows ?? []).length === 0 && (
          <li className="py-6 text-center text-sm text-zinc-500">
            {tr("No transactions match these filters.")}
            {elsewhere > 0 && (
              <span className="mt-1 block">
                {tr("You have {n} in other periods.", { n: elsewhere })} <Link className="underline" href="/transactions?all=1">{tr("Show all time")}</Link>
              </span>
            )}
          </li>
        )}
      </ul>

      <nav className="flex items-center justify-between text-sm">
        {f.page > 1 ? <Link className="underline" href={`/transactions?${qs({ page: String(f.page - 1) })}`}>{tr("Newer")}</Link> : <span />}
        <span className="text-xs text-zinc-500">{tr("Page {page} of {pages} · {total} transactions", { page: f.page, pages, total })}</span>
        {f.page < pages ? <Link className="underline" href={`/transactions?${qs({ page: String(f.page + 1) })}`}>{tr("Older")}</Link> : <span />}
      </nav>
    </main>
  );
}
