"use client";

import { inputClass } from "@/lib/form";
import type { AccountGroups } from "@/lib/ledger";
import type { NewAccount } from "@/lib/import/commit";
import { useT } from "@/components/i18n-provider";

export const NEW = "__new__";
const TYPES = ["checking", "savings", "deposit", "credit_card", "ewallet", "cash", "other"];

/** Controlled version of the grouped account picker, for screens that keep their own state. */
export function AccountPicker({
  options, value, onChange, spec, onSpec, placeholder = "Account", allowNew = false, label,
}: {
  options: AccountGroups; value: string; onChange: (v: string) => void;
  spec?: NewAccount; onSpec?: (s: NewAccount) => void;
  placeholder?: string; allowNew?: boolean; label?: string;
}) {
  const tr = useT();
  const s = spec ?? { name: "", type: "checking", parentId: null, opening: "" };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label ?? placeholder}>
        <option value="">{placeholder}</option>
        {options.standalone.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        {options.groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </optgroup>
        ))}
        {allowNew && <option value={NEW}>{tr("+ Add new account…")}</option>}
      </select>
      {allowNew && value === NEW && onSpec && (
        <fieldset className="flex flex-col gap-2 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
          <legend className="px-1 text-xs text-zinc-500">{tr("New account")}</legend>
          <input className={inputClass} placeholder={tr("Name")} value={s.name} onChange={(e) => onSpec({ ...s, name: e.target.value })} />
          <select className={inputClass} value={s.type} onChange={(e) => onSpec({ ...s, type: e.target.value })} aria-label={tr("Type")}>
            {TYPES.map((t) => <option key={t} value={t}>{tr(t.replace("_", " "))}</option>)}
          </select>
          <select className={inputClass} value={s.parentId ?? ""} onChange={(e) => onSpec({ ...s, parentId: e.target.value || null })} aria-label={tr("Parent account")}>
            <option value="">{tr("Top-level account")}</option>
            {options.parents.map((p) => <option key={p.id} value={p.id}>{tr("Pocket of {name}", { name: p.name })}</option>)}
          </select>
          <input className={inputClass} placeholder={tr("Opening balance (optional)")} inputMode="decimal" value={s.opening} onChange={(e) => onSpec({ ...s, opening: e.target.value })} />
        </fieldset>
      )}
    </div>
  );
}
