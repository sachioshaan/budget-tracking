import { SubmitButton } from "@/components/submit-button";
import { createClient } from "@/lib/supabase/server";
import { formatAmount } from "@/lib/money";
import { accountGroups, accountLabelMap } from "@/lib/ledger";
import { AccountField } from "@/components/account-field";
import { buttonClass, inputClass } from "@/lib/form";
import { addDeposit, deleteDeposit, updateDeposit } from "./actions";
import { getT } from "@/lib/i18n/server";

type Deposit = {
  id: string; account_id: string; name: string; principal: number;
  interest_rate_pct: number; start_date: string | null; maturity_date: string;
  auto_renew: boolean; status: string;
};

async function Fields({ d }: { d?: Deposit }) {
  const tr = await getT();
  return (
    <>
      <input className={inputClass} name="name" placeholder={tr("Name (e.g. Max Deposito)")} defaultValue={d?.name} required />
      <input className={inputClass} name="principal" placeholder={tr("Principal (e.g. 20.000.000)")} defaultValue={d ? d.principal / 100 : ""} required />
      <input className={inputClass} name="rate" placeholder={tr("Interest % p.a.")} defaultValue={d?.interest_rate_pct} required inputMode="decimal" />
      <label className="flex flex-col text-xs">{tr("Start date")}<input className={inputClass} type="date" name="start" defaultValue={d?.start_date ?? ""} />
      </label>
      <label className="flex flex-col text-xs">{tr("Maturity date")}<input className={inputClass} type="date" name="maturity" defaultValue={d?.maturity_date} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Status")}<select className={inputClass} name="status" defaultValue={d?.status ?? "active"}>
          <option value="active">{tr("active")}</option>
          <option value="matured">{tr("matured")}</option>
          <option value="closed">{tr("closed")}</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" name="auto_renew" defaultChecked={d?.auto_renew} />  {tr("Auto-renew")}</label>
    </>
  );
}

export default async function DepositsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const tr = await getT();
  const { error } = await searchParams;
  const supabase = await createClient();
  const [{ data: deposits }, { data: accounts }] = await Promise.all([
    supabase.from("deposits")
      .select("id,account_id,name,principal,interest_rate_pct,start_date,maturity_date,auto_renew,status")
      .order("maturity_date"),
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false).order("name"),
  ]);
  const accountName = accountLabelMap(accounts ?? []);
  const groups = accountGroups(accounts ?? []);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const daysLeft = (d: string) =>
    Math.round((Date.parse(d) - Date.parse(today)) / 86_400_000);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Time deposits")}</h1>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}
      <p className="text-xs text-zinc-500">
        {tr("These are details about a deposit (rate, maturity). The money itself is the balance of the account it belongs to, so set that on the Accounts page.")}</p>

      <ul className="flex flex-col gap-3">
        {((deposits ?? []) as Deposit[]).map((d) => {
          const left = daysLeft(d.maturity_date);
          return (
            <li key={d.id} className="rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
              <div className="flex items-baseline justify-between">
                <h2 className="font-medium">{d.name} <span className="text-xs text-zinc-500">{accountName.get(d.account_id)}</span></h2>
                <span className="font-medium">{formatAmount(Number(d.principal))}</span>
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {tr("{rate}% p.a. · matures {date}", { rate: d.interest_rate_pct, date: d.maturity_date })}
                {d.status === "active" && (left >= 0 ? ` (${tr("{n} days left", { n: left })})` : ` (${tr("{n} days overdue", { n: -left })})`)}
                {" · "}{tr(d.status)}{d.auto_renew ? ` · ${tr("auto-renew")}` : ""}
              </p>
              <details className="mt-2">
                <summary className="cursor-pointer text-xs underline">{tr("edit")}</summary>
                <div className="mt-2 flex flex-col gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
                  <form action={updateDeposit} className="flex flex-col gap-2">
                    <input type="hidden" name="id" value={d.id} />
                    <Fields d={d} />
                    <SubmitButton className={`${buttonClass} self-start`}>{tr("Save")}</SubmitButton>
                  </form>
                  <details>
                    <summary className="cursor-pointer text-xs text-red-600 underline">{tr("Delete")}</summary>
                    <form action={deleteDeposit} className="mt-1">
                      <input type="hidden" name="id" value={d.id} />
                      <p className="mb-1 text-xs">{tr("Delete {name}? This removes the deposit details only, not any account balance.", { name: d.name })}</p>
                      <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-xs text-white">{tr("Yes, delete")}</SubmitButton>
                    </form>
                  </details>
                </div>
              </details>
            </li>
          );
        })}
        {(deposits ?? []).length === 0 && <li className="text-sm text-zinc-500">{tr("No deposits yet.")}</li>}
      </ul>

      <form action={addDeposit} className="flex flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700">
        <h2 className="font-medium">{tr("Add deposit")}</h2>
        <label className="flex flex-col text-xs">{tr("Account")}<AccountField name="account_id" options={groups} placeholder={tr("Choose account")} required defaultType="deposit" />
        </label>
        <Fields />
        <SubmitButton className={`${buttonClass} self-start`}>{tr("Add")}</SubmitButton>
      </form>
    </main>
  );
}
