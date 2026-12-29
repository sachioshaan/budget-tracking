"use client";

import { useEffect, useRef, useState } from "react";
import { inputClass } from "@/lib/form";
import { useT } from "@/components/i18n-provider";

type Category = { id: string; name: string; kind: string };

/** Income/expense toggle plus a category list that only shows matching categories. */
export function KindCategory({
  categories, defaultKind = "expense", defaultCategoryId = "",
}: { categories: Category[]; defaultKind?: "income" | "expense"; defaultCategoryId?: string }) {
  const tr = useT();
  const [kind, setKind] = useState<"income" | "expense">(defaultKind);
  const [category, setCategory] = useState(defaultCategoryId);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const onReset = () => { setKind(defaultKind); setCategory(defaultCategoryId); };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [defaultKind, defaultCategoryId]);

  const choose = (k: "income" | "expense") => {
    setKind(k);
    // Drop a selection that belongs to the other type.
    if (!categories.some((c) => c.id === category && c.kind === k)) setCategory("");
  };

  return (
    <div ref={ref} className="flex flex-col gap-2">
      <div className="flex gap-4 text-sm">
        <label><input type="radio" name="kind" value="expense" checked={kind === "expense"} onChange={() => choose("expense")} />  {tr("Expense")}</label>
        <label><input type="radio" name="kind" value="income" checked={kind === "income"} onChange={() => choose("income")} />  {tr("Income")}</label>
      </div>
      <select className={inputClass} name="category_id" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={tr("Category")}>
        <option value="">{tr("No category")}</option>
        {categories.filter((c) => c.kind === kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </div>
  );
}
