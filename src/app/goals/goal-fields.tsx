import { AccountField } from "@/components/account-field";
import { inputClass } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import type { AccountGroups } from "@/lib/ledger";
import type { GoalView } from "@/lib/goal-data";

/**
 * Goal form fields. `mode` is chosen on the add page: "linked" asks where the money is kept,
 * "manual" asks how much is saved so far. Editing shows both.
 */
export async function GoalFields({ g, groups, mode }: { g?: GoalView; groups: AccountGroups; mode?: "linked" | "manual" }) {
  const tr = await getT();
  return (
    <>
      <label className="flex flex-col text-xs">{tr("Name")}<input className={inputClass} name="name" defaultValue={g?.name} placeholder={tr("e.g. Emergency fund, Bali trip")} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Target amount")}<input className={inputClass} name="target_amount" defaultValue={g ? g.target_amount / 100 : ""} inputMode="decimal" required />
      </label>
      <label className="flex flex-col text-xs">{tr("Target date (optional)")}<input className={inputClass} type="date" name="target_date" defaultValue={g?.target_date ?? ""} />
      </label>
      {mode !== "manual" && (
        <label className="flex flex-col text-xs">{tr("Where the money is kept (progress follows its balance)")}
          <AccountField name="account_id" options={groups} defaultValue={g?.account_id ?? ""} allowNew={false}
            required={mode === "linked"} {...(mode === "linked" ? {} : { allLabel: tr("Not linked: I enter the saved amount") })} />
        </label>
      )}
      {mode !== "linked" && (
        <label className="flex flex-col text-xs">{mode === "manual" ? tr("Saved so far") : tr("Saved so far (only if not linked)")}<input className={inputClass} name="saved_amount" defaultValue={g ? g.saved_amount / 100 : ""} inputMode="decimal" />
        </label>
      )}
      <label className="flex flex-col text-xs">{tr("Planned per month (optional, used for the forecast)")}<input className={inputClass} name="monthly_plan" defaultValue={g?.monthly_plan ? g.monthly_plan / 100 : ""} inputMode="decimal" />
      </label>
      <label className="flex flex-col text-xs">{tr("Notes")}<input className={inputClass} name="notes" defaultValue={g?.notes ?? ""} />
      </label>
    </>
  );
}
