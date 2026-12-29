import { SubmitButton } from "@/components/submit-button";
import { createClient } from "@/lib/supabase/server";
import { inputClass } from "@/lib/form";
import { deleteTag, renameTag } from "./actions";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";

export default async function TagsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const tr = await getT();
  const { error, saved } = await searchParams;
  const supabase = await createClient();
  const [{ data: tags }, { data: usage }] = await Promise.all([
    supabase.from("tags").select("id,name").order("name"),
    supabase.from("transaction_tags").select("tag_id").limit(10000),
  ]);
  const used = new Map<string, number>();
  for (const u of usage ?? []) used.set(u.tag_id, (used.get(u.tag_id) ?? 0) + 1);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Tags")}</h1>
        <Link href="/tags/new" className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white dark:bg-white dark:text-zinc-900">+ {tr("Add tag")}</Link>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}
      {saved && (
        <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">
          {tr("Tag saved.")} <Link className="underline" href="/tags/new">{tr("Add another")}</Link>
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {(tags ?? []).map((t) => (
          <li key={t.id} className="flex items-center gap-2">
            <form action={renameTag} className="flex flex-1 gap-2">
              <input type="hidden" name="id" value={t.id} />
              <input className={`${inputClass} flex-1`} name="name" defaultValue={t.name} aria-label={tr("Tag name")} />
              <span className="self-center text-xs text-zinc-500">{used.get(t.id) ?? 0} uses</span>
              <SubmitButton className="text-xs underline">{tr("Rename")}</SubmitButton>
            </form>
            <details>
              <summary className="cursor-pointer text-xs text-red-600 underline">{tr("Delete")}</summary>
              <form action={deleteTag} className="mt-1">
                <input type="hidden" name="id" value={t.id} />
                <p className="mb-1 text-xs">{tr("Remove #{name} from {n} transaction(s)? The transactions stay.", { name: t.name, n: used.get(t.id) ?? 0 })}</p>
                <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-xs text-white">{tr("Yes, delete")}</SubmitButton>
              </form>
            </details>
          </li>
        ))}
        {(tags ?? []).length === 0 && <li className="text-sm text-zinc-500">{tr("No tags yet. Add one here or while entering a transaction.")}</li>}
      </ul>

    </main>
  );
}
