import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass, inputClass } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { addTag } from "../actions";

export default async function NewTagPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tr = await getT();
  const sp = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add tag")}</h1>
        <Link href="/tags" className="text-sm underline">{tr("Back to tags")}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}
      <form action={addTag} className="flex flex-col gap-3">
        <input type="hidden" name="return_to" value="/tags" />
        <input type="hidden" name="error_to" value="/tags/new" />
        <label className="flex flex-col text-xs">{tr("Name")}
          <input className={inputClass} name="name" required aria-label={tr("Name")} />
        </label>
        <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save tag")}</SubmitButton>
      </form>
    </main>
  );
}
