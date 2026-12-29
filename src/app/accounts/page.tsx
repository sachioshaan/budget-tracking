import { SubmitButton } from "@/components/submit-button";
import { createClient } from "@/lib/supabase/server";
import { formatAmount } from "@/lib/money";
import { addAccount } from "./actions";
import { AccountEditor } from "./account-editor";
import { ACCOUNT_TYPES } from "./presets";
import { getT } from "@/lib/i18n/server";

type Account = {
  id: string; parent_id: string | null; name: string; type: string;
  currency: string; is_shared: boolean; opening_balance: number; external_ref: string | null;
};

const input = "rounded-md border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900";

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const tr = await getT();
  const { error } = await searchParams;
  const supabase = await createClient();
  const [{ data: accounts }, { data: balances }, { data: deposits }] = await Promise.all([
    supabase.from("accounts").select("id,parent_id,name,type,currency,is_shared,opening_balance,external_ref")
      .eq("archived", false).order("created_at"),
    supabase.from("account_balances").select("account_id,balance"),
    supabase.from("deposits").select("account_id,name,principal,interest_rate_pct,maturity_date")
      .eq("status", "active").order("maturity_date"),
  ]);

  const list = (accounts ?? []) as Account[];
  const balance = new Map((balances ?? []).map((b) => [b.account_id as string, Number(b.balance)]));
  const roots = list.filter((a) => !a.parent_id);
  const kids = (id: string) => list.filter((a) => a.parent_id === id);
  // Every account and pocket holds its own balance, so summing all rows counts each once.
  const netWorth = list.reduce((s, a) => s + (balance.get(a.id) ?? 0), 0);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Accounts")}</h1>
      </header>

      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}

      {list.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {tr("No accounts yet. Add your first account below, then add pockets under it.")}</p>
      ) : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {tr("Net worth:")} <strong>{formatAmount(netWorth)}</strong>
        </p>
      )}

      <ul className="flex flex-col gap-4">
        {roots.map((a) => {
          const children = kids(a.id);
          const own = balance.get(a.id) ?? 0;
          const total = children.reduce((s, c) => s + (balance.get(c.id) ?? 0), own);
          const accDeposits = (deposits ?? []).filter((d) => d.account_id === a.id);
          return (
            <li key={a.id} className="rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="min-w-0 break-words font-medium">
                  {a.name}{" "}
                  <span className="text-xs text-zinc-500">
                    {tr(a.type.replace("_", " "))}{a.is_shared ? "" : ` · ${tr("personal")}`}
                  </span>
                </h2>
                <span className="font-medium">
                  {children.length > 0 && <span className="mr-1 text-xs font-normal text-zinc-500">{tr("total")}</span>}
                  {formatAmount(total, a.currency)}
                </span>
              </div>
              <div className="mt-1">
                <AccountEditor id={a.id} name={a.name} type={a.type} isShared={a.is_shared} opening={a.opening_balance} externalRef={a.external_ref} />
              </div>
              {accDeposits.length > 0 && (
                <ul className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  {accDeposits.map((d) => (
                    <li key={d.name}>
                      {tr("{name}: {amount} at {rate}% p.a., matures {date}", { name: d.name, amount: formatAmount(Number(d.principal)), rate: d.interest_rate_pct, date: d.maturity_date })}
                    </li>
                  ))}
                </ul>
              )}
              {children.length > 0 && (
                <ul className="mt-3 flex flex-col gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  <li className="flex items-center justify-between text-sm">
                    <span>{tr("Main balance")} <span className="text-xs text-zinc-500">{tr("(held directly on {name})", { name: a.name })}</span></span>
                    <span>{formatAmount(own, a.currency)}</span>
                  </li>
                  {children.map((c) => (
                    <li key={c.id} className="flex flex-col gap-1 text-sm">
                      <div className="flex items-center justify-between">
                        <span>{c.name} <span className="text-xs text-zinc-500">{tr("pocket")}</span></span>
                        <span>{formatAmount(balance.get(c.id) ?? 0, c.currency)}</span>
                      </div>
                      <AccountEditor id={c.id} name={c.name} type={c.type} isShared={c.is_shared} opening={c.opening_balance} externalRef={c.external_ref} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      <form action={addAccount} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
        <h2 className="font-medium">{tr("Add account or pocket")}</h2>
        <input className={input} name="name" placeholder={tr("Name")} required />
        <select className={input} name="type" defaultValue="checking">
          {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{tr(t.replace("_", " "))}</option>)}
        </select>
        <select className={input} name="parent_id" defaultValue="">
          <option value="">{tr("No parent (top-level account)")}</option>
          {roots.map((r) => <option key={r.id} value={r.id}>{tr("Pocket of {name}", { name: r.name })}</option>)}
        </select>
        <input className={input} name="opening" placeholder={tr("Opening balance (e.g. 1.500.000)")} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_shared" defaultChecked />  {tr("Shared with household")}</label>
        <SubmitButton className="rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700">{tr("Add")}</SubmitButton>
      </form>
    </main>
  );
}
