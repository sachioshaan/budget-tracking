"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AccountPicker } from "@/components/account-picker";
import { SubmitButton } from "@/components/submit-button";
import { addTransaction } from "@/app/transactions/actions";
import { categoryFor } from "@/lib/categorize";
import { inputClass } from "@/lib/form";
import { formatAmount } from "@/lib/money";
import { parseQuickAdd } from "@/lib/quick-add";
import type { QuickAddData } from "@/lib/quick-add-data";
import { useT } from "@/components/i18n-provider";

type Override = Partial<{ kind: "income" | "expense"; amount: string; date: string; accountId: string; categoryId: string; merchant: string }>;

/** One line in, a filled-in transaction out: "kopi 25rb kemarin", "gaji 8jt", "coffee 4.5k gopay #work". */
export function QuickAdd({ data, today, returnTo, errorTo, autoFocus = false }: {
  data: QuickAddData; today: string;
  /** After saving, go here with a "saved" note (otherwise stay on this page). */
  returnTo?: string;
  /** Where to show an error (otherwise the transaction list). */
  errorTo?: string;
  autoFocus?: boolean;
}) {
  const tr = useT();
  const [text, setText] = useState("");
  const [o, setO] = useState<Override>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => parseQuickAdd(text, { today, accounts: data.accounts }), [text, today, data.accounts]);

  const kind = o.kind ?? parsed.kind;
  const amount = o.amount ?? (parsed.amount !== null ? String(parsed.amount / 100) : "");
  const accountId = o.accountId ?? parsed.accountId ?? data.defaultAccountId;
  const merchant = o.merchant ?? parsed.merchant;
  const ruleCategory = categoryFor(data.rules, data.categories, `${merchant} ${text}`, kind) ?? "";
  const category = data.categories.some((c) => c.id === (o.categoryId ?? ruleCategory) && c.kind === kind) ? (o.categoryId ?? ruleCategory) : "";
  const date = o.date ?? parsed.date;
  // Keep what the offline page needs: accounts, categories and the usual account.
  useEffect(() => {
    try {
      localStorage.setItem("bt-offline-data", JSON.stringify({
        accounts: data.accounts, categories: data.categories, defaultAccountId: data.defaultAccountId, savedAt: Date.now(),
      }));
    } catch { /* storage full or blocked: offline entry just will not be available */ }
  }, [data]);

  // The "Add" tab links here: jump straight into typing.
  useEffect(() => {
    if (autoFocus || window.location.hash === "#quick-add") inputRef.current?.focus();
  }, [autoFocus]);

  const set = (p: Override) => setO((x) => ({ ...x, ...p }));
  const ready = text.trim().length > 0 && Number(amount.replace(/[^\d.]/g, "")) > 0 && !!accountId;

  return (
    <form
      id="quick-add"
      className="flex scroll-mt-4 flex-col gap-2 rounded-md border border-zinc-300 p-4 dark:border-zinc-700"
      action={async (fd) => { await addTransaction(fd); setText(""); setO({}); }}
    >
      <label className="font-medium" htmlFor="quick-add-text">{tr("Quick add")}</label>
      <input
        id="quick-add-text" ref={inputRef} className={`${inputClass} py-2 text-base`} value={text} autoComplete="off"
        onChange={(e) => { setText(e.target.value); setO({}); }}
        placeholder={tr("kopi 25rb kemarin · gaji 8jt · lunch 45.000 bca #work")}
      />
      {text.trim() && (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-xs text-zinc-500">
            {amount ? tr(kind === "income" ? "Income of {amount}" : "Expense of {amount}", { amount: formatAmount(Math.round(Number(amount.replace(/[^\d.]/g, "")) * 100)) }) : tr("I could not find an amount. Type one like 25rb, 25.000 or 1,5jt.")}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <select className={inputClass} name="kind" value={kind} onChange={(e) => set({ kind: e.target.value as "income" | "expense", categoryId: "" })} aria-label={tr("Type")}>
              <option value="expense">{tr("Expense")}</option>
              <option value="income">{tr("Income")}</option>
            </select>
            <input className={inputClass} name="amount" value={amount} onChange={(e) => set({ amount: e.target.value })} inputMode="decimal" aria-label={tr("Amount")} placeholder={tr("Amount")} />
            <input className={inputClass} type="date" name="date" value={date} onChange={(e) => set({ date: e.target.value })} aria-label={tr("Date")} />
            <select className={inputClass} name="category_id" value={category} onChange={(e) => set({ categoryId: e.target.value })} aria-label={tr("Category")}>
              <option value="">{tr("No category")}</option>
              {data.categories.filter((c) => c.kind === kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <input className={inputClass} name="merchant" value={merchant} onChange={(e) => set({ merchant: e.target.value })} aria-label={tr("Merchant or payee")} placeholder={tr("What was it")} />
          <AccountPicker options={data.groups} value={accountId} onChange={(v) => set({ accountId: v })} placeholder={tr("Choose account")} label={tr("Account")} />
          <input type="hidden" name="account_id" value={accountId} />
          <input type="hidden" name="tags" value={parsed.tags.join(",")} />
          <input type="hidden" name="notes" value="" />
          {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
          {errorTo && <input type="hidden" name="error_to" value={errorTo} />}
          <SubmitButton className="self-start rounded-md bg-zinc-900 px-3 py-2 text-sm text-white disabled:opacity-40 dark:bg-white dark:text-zinc-900" pendingText="Saving…" disabled={!ready}>
            {tr("Add")}</SubmitButton>
          {!ready && <p className="text-xs text-zinc-500">{!accountId ? tr("Choose an account to continue.") : ""}</p>}
        </div>
      )}
    </form>
  );
}
