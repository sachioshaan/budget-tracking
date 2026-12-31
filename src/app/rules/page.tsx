import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { categoryFor, type CategoryRule } from "@/lib/categorize";
import { fetchAll } from "@/lib/fetch-all";
import { SubmitButton } from "@/components/submit-button";
import { applyCategoryRules, deleteCategoryRule, updateCategoryRule } from "./actions";
import { RuleFields } from "./rule-fields";
import { getT } from "@/lib/i18n/server";

const btn = "rounded-md border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700";
type Cat = { id: string; name: string; kind: string };
type Rule = CategoryRule;

export default async function RulesPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; saved?: string }> }) {
  const tr = await getT();
  const { error, ok, saved } = await searchParams;
  const supabase = await createClient();
  const [{ data: rulesData }, { data: cats }] = await Promise.all([
    supabase.from("category_rules").select("id,pattern,category_id,priority,active").order("priority", { ascending: false }).order("pattern"),
    supabase.from("categories").select("id,name,kind").eq("archived", false).order("name"),
  ]);
  const rules = (rulesData ?? []) as Rule[];
  const categories = (cats ?? []) as Cat[];
  const name = new Map(categories.map((c) => [c.id, c.name]));

  // How many uncategorized transactions the rules would fill in right now.
  const uncategorized = await fetchAll<{ kind: "income" | "expense"; merchant: string | null; notes: string | null }>((a, b) =>
    supabase.from("transactions").select("kind,merchant,notes").is("category_id", null)
      .in("kind", ["income", "expense"]).order("occurred_on").order("id").range(a, b));
  const wouldFill = uncategorized.filter((t) => categoryFor(rules, categories, `${t.merchant ?? ""} ${t.notes ?? ""}`, t.kind)).length;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Category rules")}</h1>
        <Link href="/rules/new" className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white dark:bg-white dark:text-zinc-900">+ {tr("Add rule")}</Link>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}
      {saved && (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">
          {tr("Rule saved.")} <Link className="underline" href="/rules/new">{tr("Add another")}</Link>
        </p>
      )}
      {ok && <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">{tr(ok)}</p>}
      <p className="text-xs text-zinc-500">
        {tr("Rules pick a category for you in quick add and when you import statements. Matching ignores upper and lower case. You can also create one while editing a transaction.")}</p>

      <section className="rounded-md border border-zinc-300 p-3 text-sm dark:border-zinc-700">
        <p>{tr("{n} transaction(s) have no category. These rules would fill in {fill} of them.", { n: uncategorized.length, fill: wouldFill })}</p>
        <form action={applyCategoryRules} className="mt-2">
          <SubmitButton className={btn} pendingText="Applying…">{tr("Apply to those {n}", { n: wouldFill })}</SubmitButton>
        </form>
      </section>

      <ul className="flex flex-col gap-2">
        {rules.map((r) => (
          <li key={r.id} className={`rounded-md border border-zinc-300 p-3 text-sm dark:border-zinc-700 ${r.active ? "" : "opacity-60"}`}>
            <div className="flex justify-between gap-2">
              <span className="min-w-0 break-words">&ldquo;{r.pattern}&rdquo; → <strong>{name.get(r.category_id) ?? "?"}</strong></span>
              <span className="shrink-0 text-xs text-zinc-500">{r.active ? `priority ${r.priority}` : "off"}</span>
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer text-xs underline">{tr("edit")}</summary>
              <div className="mt-2 flex flex-col gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
                <form action={updateCategoryRule} className="flex flex-col gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <RuleFields r={r} categories={categories} />
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="active" defaultChecked={r.active} />  {tr("Active")}</label>
                  <SubmitButton className={`${btn} self-start`}>{tr("Save")}</SubmitButton>
                </form>
                <details>
                  <summary className="cursor-pointer text-xs text-red-600 underline">{tr("Delete")}</summary>
                  <form action={deleteCategoryRule} className="mt-1">
                    <input type="hidden" name="id" value={r.id} />
                    <p className="mb-1 text-xs">{tr("Delete this rule? Transactions already categorized keep their category.")}</p>
                    <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-xs text-white">{tr("Yes, delete")}</SubmitButton>
                  </form>
                </details>
              </div>
            </details>
          </li>
        ))}
        {rules.length === 0 && <li className="text-sm text-zinc-500">{tr("No rules yet. Add one below.")}</li>}
      </ul>

    </main>
  );
}
