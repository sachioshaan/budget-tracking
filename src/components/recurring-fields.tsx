"use client";

import { useState } from "react";
import { AccountField } from "@/components/account-field";
import { inputClass } from "@/lib/form";
import type { AccountGroups } from "@/lib/ledger";
import { useT } from "@/components/i18n-provider";

type Category = { id: string; name: string; kind: string };
export type RecurringDefaults = {
  name?: string; kind?: string; amount?: number; account_id?: string; to_account_id?: string | null;
  category_id?: string | null; merchant?: string | null; notes?: string | null; frequency?: string; every?: number;
  start_on?: string; ends_on?: string | null; auto_post?: boolean; active?: boolean;
};

/** Fields for a recurring rule. The "to account" and category list follow the chosen type. */
export function RecurringFields({
  groups, categories, defaults = {}, today, showActive = false, lockKind,
}: {
  groups: AccountGroups; categories: Category[]; defaults?: RecurringDefaults; today: string; showActive?: boolean;
  /** On the add page the type was chosen on a tab, so it is fixed and not asked again. */
  lockKind?: "income" | "expense" | "transfer";
}) {
  const tr = useT();
  const [kind, setKind] = useState(lockKind ?? defaults.kind ?? "expense");
  return (
    <>
      <label className="flex flex-col text-xs">{tr("Name")}<input className={inputClass} name="name" defaultValue={defaults.name} placeholder={tr("e.g. Rent, Netflix, Salary")} required />
      </label>
      {lockKind ? (
        <input type="hidden" name="kind" value={lockKind} />
      ) : (
        <label className="flex flex-col text-xs">{tr("Type")}<select className={inputClass} name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="expense">{tr("Expense")}</option>
            <option value="income">{tr("Income")}</option>
            <option value="transfer">{tr("Transfer between my accounts")}</option>
          </select>
        </label>
      )}
      <label className="flex flex-col text-xs">{tr("Amount")}<input className={inputClass} name="amount" defaultValue={defaults.amount ? defaults.amount / 100 : ""} placeholder="e.g. 1.500.000" inputMode="decimal" required />
      </label>
      <label className="flex flex-col text-xs">{kind === "transfer" ? tr("From account") : tr("Account")}
        <AccountField name="account_id" options={groups} defaultValue={defaults.account_id} allowNew={false} required />
      </label>
      {kind === "transfer" ? (
        <label className="flex flex-col text-xs">{tr("To account")}<AccountField name="to_account_id" options={groups} defaultValue={defaults.to_account_id ?? ""} allowNew={false} required />
        </label>
      ) : (
        <>
          <label className="flex flex-col text-xs">{tr("Category")}<select className={inputClass} name="category_id" defaultValue={defaults.category_id ?? ""} key={kind}>
              <option value="">{tr("No category")}</option>
              {categories.filter((c) => c.kind === kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col text-xs">{tr("Merchant or payee (optional)")}<input className={inputClass} name="merchant" defaultValue={defaults.merchant ?? ""} />
          </label>
        </>
      )}
      <label className="flex flex-col text-xs">{tr("Repeats")}<span className="flex gap-2">
          <span className="flex items-center gap-1 text-xs">every
            <input className={`${inputClass} w-16`} type="number" name="every" min={1} max={52} defaultValue={defaults.every ?? 1} aria-label={tr("Every")} />
          </span>
          <select className={`${inputClass} flex-1`} name="frequency" defaultValue={defaults.frequency ?? "monthly"} aria-label={tr("Frequency")}>
            <option value="weekly">{tr("week(s)")}</option>
            <option value="monthly">{tr("month(s)")}</option>
            <option value="yearly">{tr("year(s)")}</option>
          </select>
        </span>
      </label>
      <label className="flex flex-col text-xs">{tr("First date (the day of the month it repeats on)")}<input className={inputClass} type="date" name="start_on" defaultValue={defaults.start_on ?? today} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Stops after (optional)")}<input className={inputClass} type="date" name="ends_on" defaultValue={defaults.ends_on ?? ""} />
      </label>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" name="auto_post" defaultChecked={defaults.auto_post} />
        {tr("Add it automatically when it is due (otherwise you confirm it)")}</label>
      {showActive && (
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" name="active" defaultChecked={defaults.active ?? true} />  {tr("Active")}</label>
      )}
    </>
  );
}
