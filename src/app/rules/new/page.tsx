import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { addCategoryRule } from "../actions";
import { RuleFields } from "../rule-fields";

export default async function NewRulePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tr = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: categories } = await supabase.from("categories").select("id,name,kind").eq("archived", false).order("name");
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add rule")}</h1>
        <Link href="/rules" className="text-sm underline">{tr("Back to rules")}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}
      <form action={addCategoryRule} className="flex flex-col gap-3">
        <input type="hidden" name="return_to" value="/rules" />
        <input type="hidden" name="error_to" value="/rules/new" />
        <RuleFields categories={categories ?? []} />
        <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save rule")}</SubmitButton>
      </form>
    </main>
  );
}
