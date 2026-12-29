import { inputClass } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import type { CategoryRule } from "@/lib/categorize";

type Cat = { id: string; name: string; kind: string };

export async function RuleFields({ r, categories }: { r?: CategoryRule; categories: Cat[] }) {
  const tr = await getT();
  return (
    <>
      <label className="flex flex-col text-xs">{tr("When the merchant or statement text contains")}<input className={inputClass} name="pattern" defaultValue={r?.pattern} placeholder={tr("e.g. kopi kenangan, spbu, pln")} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Use category")}
        <select className={inputClass} name="category_id" defaultValue={r?.category_id ?? ""} required aria-label={tr("Category")}>
          <option value="" disabled>{tr("Choose category")}</option>
          <optgroup label={tr("Expense")}>{categories.filter((c) => c.kind === "expense").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          <optgroup label={tr("Income")}>{categories.filter((c) => c.kind === "income").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
        </select>
      </label>
      <label className="flex flex-col text-xs">{tr("Priority (higher wins; otherwise the longer text wins)")}<input className={inputClass} type="number" name="priority" defaultValue={r?.priority ?? 0} />
      </label>
    </>
  );
}
