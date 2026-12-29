import { inputClass } from "@/lib/form";
import { AccountField } from "@/components/account-field";
import { getT } from "@/lib/i18n/server";
import type { DistRule } from "@/lib/budget";

type Groups = Parameters<typeof AccountField>[0]["options"];
type BudgetOption = { id: string; label: string };

/** `lockKind` fixes the kind (add page tabs) and shows only the matching field. Without it, the edit form shows all. */
export async function AllocationRuleFields({
  r, groups, budgets, lockKind,
}: { r?: DistRule; groups: Groups; budgets: BudgetOption[]; lockKind?: "fixed" | "percent" | "budget" }) {
  const tr = await getT();
  const kind = lockKind ?? r?.kind ?? "fixed";
  const showAmount = !lockKind || lockKind === "fixed";
  const showPercent = !lockKind || lockKind === "percent";
  const showBudget = !lockKind || lockKind === "budget";
  return (
    <>
      <label className="flex flex-col text-xs">{tr("Name")}<input className={inputClass} name="name" defaultValue={r?.name} placeholder={tr("e.g. Daily spending")} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Take from (where the income lands)")}<AccountField name="from_account_id" options={groups} defaultValue={r?.from_account_id} allowNew={false} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Move to (pocket or account)")}<AccountField name="to_account_id" options={groups} defaultValue={r?.to_account_id} allowNew={false} required />
      </label>
      {lockKind ? (
        <input type="hidden" name="kind" value={lockKind} />
      ) : (
        <>
          <label className="flex flex-col text-xs">{tr("How much")}<select className={inputClass} name="kind" defaultValue={kind}>
              <option value="fixed">{tr("A fixed amount")}</option>
              <option value="percent">{tr("A percent of the income")}</option>
              <option value="budget">{tr("The amount of a budget for that period")}</option>
            </select>
          </label>
          <p className="text-xs text-zinc-500">{tr("Fill in the one field that matches your choice; the others are ignored.")}</p>
        </>
      )}
      {showAmount && <input className={inputClass} name="amount" placeholder={tr("Fixed amount (e.g. 1.500.000)")} defaultValue={r?.amount ? r.amount / 100 : ""} inputMode="decimal" aria-label={tr("Fixed amount (e.g. 1.500.000)")} />}
      {showPercent && <input className={inputClass} name="percent" placeholder={tr("Percent (e.g. 20)")} defaultValue={r?.percent ?? ""} inputMode="decimal" aria-label={tr("Percent (e.g. 20)")} />}
      {showBudget && (
        <select className={inputClass} name="budget_id" defaultValue={r?.budget_id ?? ""} aria-label={tr("Budget")}>
          <option value="">{tr("Budget…")}</option>
          {budgets.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </select>
      )}
      <label className="flex flex-col text-xs">{tr("Order (lower runs first)")}<input className={inputClass} name="sort_order" type="number" defaultValue={r?.sort_order ?? 0} />
      </label>
    </>
  );
}
