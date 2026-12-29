import { SubmitButton } from "@/components/submit-button";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addCategory, removeCategory, renameCategory } from "./actions";
import { getT } from "@/lib/i18n/server";

const input = "rounded-md border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900";

export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const tr = await getT();
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("categories").select("id,name,kind").eq("archived", false).order("name");
  const categories = data ?? [];

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Categories")}</h1>
        <Link href="/rules" className="text-sm underline">{tr("Rules")}</Link>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}

      {(["expense", "income"] as const).map((kind) => (
        <section key={kind} className="flex flex-col gap-2">
          <h2 className="font-medium capitalize">{kind}</h2>
          <ul className="flex flex-col gap-1">
            {categories.filter((c) => c.kind === kind).map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <form action={renameCategory} className="flex flex-1 gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  <input className={`${input} flex-1`} name="name" defaultValue={c.name} aria-label={tr("Category name")} />
                  <SubmitButton className="text-xs underline">{tr("Rename")}</SubmitButton>
                </form>
                <form action={removeCategory}>
                  <input type="hidden" name="id" value={c.id} />
                  <SubmitButton className="text-xs text-red-600 underline">{tr("Delete")}</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <form action={addCategory} className="flex gap-2">
            <input type="hidden" name="kind" value={kind} />
            <input className={`${input} flex-1`} name="name" placeholder={`New ${kind} category`} required />
            <SubmitButton className="rounded-md border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700">{tr("Add")}</SubmitButton>
          </form>
        </section>
      ))}
      <p className="text-xs text-zinc-500">{tr("A category that already has transactions is archived instead of deleted, so history keeps its label.")}</p>
    </main>
  );
}
