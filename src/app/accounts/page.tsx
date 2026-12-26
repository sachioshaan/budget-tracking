import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatAmount } from "@/lib/money";
import { addAccount, applyPreset, archiveAccount, setOpeningBalance } from "./actions";
import { ACCOUNT_TYPES } from "./presets";

type Account = {
  id: string; parent_id: string | null; name: string; type: string;
  currency: string; is_shared: boolean; opening_balance: number;
};

const input = "rounded-md border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900";

export default async function AccountsPage() {
  const supabase = await createClient();
  const [{ data: accounts }, { data: balances }, { data: deposits }] = await Promise.all([
    supabase.from("accounts").select("id,parent_id,name,type,currency,is_shared,opening_balance")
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
        <h1 className="text-2xl font-semibold">Accounts</h1>
        <Link href="/" className="text-sm underline">Home</Link>
      </header>

      {list.length === 0 ? (
        <form action={applyPreset} className="rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
          <p className="mb-3 text-sm">
            Start with BCA, the BCA credit card, Krom Savings with its pockets, and Krom Deposito.
            Balances start at zero and you can edit them next.
          </p>
          <button className="rounded-md bg-zinc-900 px-3 py-2 text-white dark:bg-white dark:text-zinc-900">
            Set up my accounts
          </button>
        </form>
      ) : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Net worth: <strong>{formatAmount(netWorth)}</strong>
        </p>
      )}

      <ul className="flex flex-col gap-4">
        {roots.map((a) => {
          const children = kids(a.id);
          const total = children.length
            ? children.reduce((s, c) => s + (balance.get(c.id) ?? 0), balance.get(a.id) ?? 0)
            : (balance.get(a.id) ?? 0);
          const accDeposits = (deposits ?? []).filter((d) => d.account_id === a.id);
          return (
            <li key={a.id} className="rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
              <div className="flex items-baseline justify-between">
                <h2 className="font-medium">{a.name} <span className="text-xs text-zinc-500">{a.type.replace("_", " ")}{a.is_shared ? "" : " · personal"}</span></h2>
                <span className="font-medium">{formatAmount(total, a.currency)}</span>
              </div>
              {accDeposits.length > 0 && (
                <ul className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  {accDeposits.map((d) => (
                    <li key={d.name}>
                      {d.name}: {formatAmount(Number(d.principal))} at {d.interest_rate_pct}% p.a., matures {d.maturity_date}
                    </li>
                  ))}
                </ul>
              )}
              {children.length > 0 && (
                <ul className="mt-3 flex flex-col gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  {children.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>{c.name}</span>
                      <span className="flex items-center gap-2">
                        {formatAmount(balance.get(c.id) ?? 0, c.currency)}
                        <details>
                          <summary className="cursor-pointer text-xs underline">edit</summary>
                          <form action={setOpeningBalance} className="mt-1 flex gap-1">
                            <input type="hidden" name="id" value={c.id} />
                            <input className={`${input} w-32`} name="opening" defaultValue={c.opening_balance / 100} aria-label={`Opening balance for ${c.name}`} />
                            <button className="text-xs underline">save</button>
                          </form>
                          <form action={archiveAccount}>
                            <input type="hidden" name="id" value={c.id} />
                            <button className="text-xs text-red-600 underline">archive</button>
                          </form>
                        </details>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {children.length === 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs underline">edit</summary>
                  <form action={setOpeningBalance} className="mt-1 flex gap-1">
                    <input type="hidden" name="id" value={a.id} />
                    <input className={`${input} w-40`} name="opening" defaultValue={a.opening_balance / 100} aria-label={`Opening balance for ${a.name}`} />
                    <button className="text-xs underline">save</button>
                  </form>
                  <form action={archiveAccount}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="text-xs text-red-600 underline">archive</button>
                  </form>
                </details>
              )}
            </li>
          );
        })}
      </ul>

      <form action={addAccount} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
        <h2 className="font-medium">Add account or pocket</h2>
        <input className={input} name="name" placeholder="Name" required />
        <select className={input} name="type" defaultValue="checking">
          {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
        </select>
        <select className={input} name="parent_id" defaultValue="">
          <option value="">No parent (top-level account)</option>
          {roots.map((r) => <option key={r.id} value={r.id}>Pocket of {r.name}</option>)}
        </select>
        <input className={input} name="opening" placeholder="Opening balance (e.g. 1.500.000)" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_shared" defaultChecked /> Shared with household
        </label>
        <button className="rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700">Add</button>
      </form>
    </main>
  );
}
