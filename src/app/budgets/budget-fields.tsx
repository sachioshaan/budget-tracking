import { inputClass } from "@/lib/form";
import { getT } from "@/lib/i18n/server";

export const TYPE_LABEL: Record<string, string> = {
  recurring_fixed: "Recurring, fixed amount",
  recurring_variable: "Recurring, variable amount",
  one_time: "One-time",
};

type Cat = { id: string; name: string };
type BudgetLike = { id?: string; category_id?: string; type?: string; amount?: number; starts_on?: string; ends_on?: string | null; notes?: string | null };

export async function BudgetFields({ b, categories, defaultStart, fixedType }: {
  b?: BudgetLike; categories: Cat[]; defaultStart: string;
  /** On the add page the type was chosen on a tab, so it is not asked again. */
  fixedType?: string;
}) {
  const tr = await getT();
  return (
    <>
      <label className="flex flex-col text-xs">{tr("Category")}<select className={inputClass} name="category_id" defaultValue={b?.category_id ?? ""} required>
          <option value="" disabled>{tr("Choose category")}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {fixedType ? (
        <input type="hidden" name="type" value={fixedType} />
      ) : (
        <label className="flex flex-col text-xs">{tr("Type")}<select className={inputClass} name="type" defaultValue={b?.type ?? "recurring_fixed"}>
            {Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{tr(l)}</option>)}
          </select>
        </label>
      )}
      <label className="flex flex-col text-xs">{tr("Amount per period (one-time: total)")}<input className={inputClass} name="amount" defaultValue={b?.amount ? b.amount / 100 : ""} placeholder="e.g. 2.000.000" inputMode="decimal" required />
      </label>
      <label className="flex flex-col text-xs">{tr("Starts on")}<input className={inputClass} type="date" name="starts_on" defaultValue={b?.starts_on ?? defaultStart} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Ends on (required for one-time, optional otherwise)")}<input className={inputClass} type="date" name="ends_on" defaultValue={b?.ends_on ?? ""} required={(fixedType ?? b?.type) === "one_time"} />
      </label>
      <label className="flex flex-col text-xs">{tr("Notes")}<input className={inputClass} name="notes" defaultValue={b?.notes ?? ""} />
      </label>
    </>
  );
}

