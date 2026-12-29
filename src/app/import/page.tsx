import { SubmitButton } from "@/components/submit-button";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { accountGroups } from "@/lib/ledger";
import { buttonClass } from "@/lib/form";
import { commitImport, undoImport } from "./actions";
import { ImportWizard } from "./wizard";
import { getT } from "@/lib/i18n/server";

export default async function ImportPage() {
  const tr = await getT();
  const supabase = await createClient();
  const [{ data: accounts }, { data: categories }, { data: batches }, { data: rules }] = await Promise.all([
    supabase.from("accounts").select("id,name,type,parent_id,external_ref").eq("archived", false),
    supabase.from("categories").select("id,name,kind").eq("archived", false).order("name"),
    supabase.from("import_batches").select("id,created_at,file_name,bank,period,summary")
      .order("created_at", { ascending: false }).limit(20),
    supabase.from("category_rules").select("id,pattern,category_id,priority,active"),
  ]);
  const list = accounts ?? [];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Import statements")}</h1>
      </header>

      {list.length === 0 ? (
        <p className="text-sm">{tr("Add your accounts first on the")} <Link className="underline" href="/accounts">{tr("Accounts")}</Link> page.</p>
      ) : (
        <ImportWizard
          groups={accountGroups(list)}
          accounts={list.map((a) => ({ id: a.id, name: a.name, type: a.type, externalRef: a.external_ref }))}
          categories={categories ?? []}
          rules={rules ?? []}
          commit={commitImport}
        />
      )}

      <section>
        <h2 className="mb-2 font-medium">{tr("Past imports")}</h2>
        <ul className="flex flex-col gap-2">
          {(batches ?? []).map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="min-w-0 break-words">
                {new Date(b.created_at).toLocaleDateString("en-CA")} · {b.file_name} · {b.period}
                <span className="block text-xs text-zinc-500">
                  {b.summary ? `${b.summary.inserted} added, ${b.summary.duplicates} skipped, ${b.summary.adopted} matched` : ""}
                </span>
              </span>
              <details>
                <summary className="cursor-pointer text-xs text-red-600 underline">{tr("Undo")}</summary>
                <form action={undoImport} className="mt-1">
                  <input type="hidden" name="id" value={b.id} />
                  <p className="mb-1 max-w-xs text-xs">
                    {tr("Removes everything this import added, including the other side of its transfers. Entries you made by hand and only matched are kept.")}</p>
                  <SubmitButton className={`${buttonClass} text-red-600`}>{tr("Yes, undo this import")}</SubmitButton>
                </form>
              </details>
            </li>
          ))}
          {(batches ?? []).length === 0 && <li className="text-sm text-zinc-500">{tr("Nothing imported yet.")}</li>}
        </ul>
      </section>
    </main>
  );
}
