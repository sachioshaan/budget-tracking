"use client";

import { useEffect, useRef, useState } from "react";
import { inputClass } from "@/lib/form";
import type { AccountGroups } from "@/lib/ledger";
import { useT } from "@/components/i18n-provider";

const TYPES = ["checking", "savings", "deposit", "credit_card", "ewallet", "cash", "other"];
const NEW = "__new__";

type Props = {
  name: string;
  options: AccountGroups;
  placeholder?: string;
  required?: boolean;
  defaultValue?: string;
  /** Show "Add new account" and inline fields. Off for filters. */
  allowNew?: boolean;
  /** Include an "All" entry (filters). */
  allLabel?: string;
  defaultType?: string;
};

export function AccountField({
  name, options, placeholder = "Account", required, defaultValue = "", allowNew = true, allLabel, defaultType = "checking",
}: Props) {
  const tr = useT();
  const [value, setValue] = useState(defaultValue);
  const ref = useRef<HTMLSelectElement>(null);

  // React resets the form after a server action; keep our state in sync.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onReset = () => setValue(defaultValue);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [defaultValue]);

  return (
    <div className="flex flex-col gap-2">
      <select
        ref={ref}
        className={inputClass}
        name={name}
        required={required}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label={placeholder}
      >
        {allLabel !== undefined ? (
          <option value="">{allLabel}</option>
        ) : (
          <option value="" disabled>{placeholder}</option>
        )}
        {options.standalone.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        {options.groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </optgroup>
        ))}
        {allowNew && <option value={NEW}>{tr("+ Add new account…")}</option>}
      </select>

      {value === NEW && (
        <fieldset className="flex flex-col gap-2 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
          <legend className="px-1 text-xs text-zinc-500">{tr("New account")}</legend>
          <input className={inputClass} name={`${name}__new_name`} placeholder={tr("Name")} required />
          <select className={inputClass} name={`${name}__new_type`} defaultValue={defaultType} aria-label={tr("Type")}>
            {TYPES.map((t) => <option key={t} value={t}>{tr(t.replace("_", " "))}</option>)}
          </select>
          <select className={inputClass} name={`${name}__new_parent`} defaultValue="" aria-label={tr("Parent account")}>
            <option value="">{tr("Top-level account")}</option>
            {options.parents.map((p) => <option key={p.id} value={p.id}>{tr("Pocket of {name}", { name: p.name })}</option>)}
          </select>
          <input className={inputClass} name={`${name}__new_opening`} placeholder={tr("Opening balance (optional)")} inputMode="decimal" />
        </fieldset>
      )}
    </div>
  );
}
