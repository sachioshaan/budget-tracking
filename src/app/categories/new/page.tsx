import Link from "next/link";
import { SegmentedTabs } from "@/components/segmented-tabs";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass, inputClass } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { addCategory } from "../actions";

export default async function NewCategoryPage({ searchParams }: { searchParams: Promise<{ type?: string; error?: string }> }) {
  const tr = await getT();
  const sp = await searchParams;
  const kind = sp.type === "income" ? "income" : "expense";
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add category")}</h1>
        <Link href="/categories" className="text-sm underline">{tr("Back to categories")}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}
      <SegmentedTabs
        label={tr("Type")}
        tabs={[
          { href: "/categories/new?type=expense", label: tr("Expense"), active: kind === "expense" },
          { href: "/categories/new?type=income", label: tr("Income"), active: kind === "income" },
        ]}
      />
      <form action={addCategory} className="flex flex-col gap-3">
        <input type="hidden" name="return_to" value="/categories" />
        <input type="hidden" name="error_to" value={`/categories/new?type=${kind}`} />
        <input type="hidden" name="kind" value={kind} />
        <label className="flex flex-col text-xs">{tr("Name")}
          <input className={inputClass} name="name" required aria-label={tr("Name")} />
        </label>
        <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save category")}</SubmitButton>
      </form>
    </main>
  );
}
