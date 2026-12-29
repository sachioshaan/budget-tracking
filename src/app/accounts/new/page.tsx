import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SegmentedTabs } from "@/components/segmented-tabs";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass, inputClass } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { addAccount } from "../actions";
import { ACCOUNT_TYPES } from "../presets";

type SP = { type?: string; error?: string; parent?: string };

export default async function NewAccountPage({ searchParams }: { searchParams: Promise<SP> }) {
  const tr = await getT();
  const sp = await searchParams;
  const type = sp.type === "pocket" ? "pocket" : "account";
  const supabase = await createClient();
  const { data: roots } = await supabase
    .from("accounts").select("id,name").is("parent_id", null).eq("archived", false).order("name");
  const errorTo = `/accounts/new?type=${type}`;
  const hidden = (
    <>
      <input type="hidden" name="return_to" value="/accounts" />
      <input type="hidden" name="error_to" value={errorTo} />
    </>
  );

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{tr("Add account")}</h1>
        <Link href="/accounts" className="text-sm underline">{tr("Back to accounts")}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(sp.error)}</p>}

      <SegmentedTabs
        label={tr("What to add")}
        tabs={[
          { href: "/accounts/new?type=account", label: tr("Account"), active: type === "account" },
          { href: "/accounts/new?type=pocket", label: tr("Pocket"), active: type === "pocket" },
        ]}
      />

      {type === "account" ? (
        <form action={addAccount} className="flex flex-col gap-3">
          {hidden}
          <p className="text-xs text-zinc-500">{tr("A bank account, card, e-wallet or cash. Pockets can be added inside it later.")}</p>
          <input className={inputClass} name="name" placeholder={tr("Name")} required autoFocus />
          <select className={inputClass} name="type" defaultValue="checking" aria-label={tr("Type")}>
            {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{tr(t.replace("_", " "))}</option>)}
          </select>
          <input className={inputClass} name="opening" placeholder={tr("Opening balance (e.g. 1.500.000)")} inputMode="decimal" />
          <input className={inputClass} name="external_ref" placeholder={tr("Account number on statements (optional, used to match imports)")} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_shared" defaultChecked /> {tr("Shared with household")}</label>
          <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save account")}</SubmitButton>
        </form>
      ) : (roots ?? []).length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {tr("A pocket lives inside an account. Add an account first.")}{" "}
          <Link className="underline" href="/accounts/new?type=account">{tr("Add account")}</Link>
        </p>
      ) : (
        <form action={addAccount} className="flex flex-col gap-3">
          {hidden}
          <p className="text-xs text-zinc-500">{tr("A pocket is a separate balance inside an account, such as a savings pocket or a daily-spending pocket.")}</p>
          <select className={inputClass} name="parent_id" required defaultValue={sp.parent ?? ""} aria-label={tr("Inside which account")}>
            <option value="" disabled>{tr("Inside which account")}</option>
            {(roots ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <input className={inputClass} name="name" placeholder={tr("Pocket name")} required autoFocus />
          <input className={inputClass} name="opening" placeholder={tr("Opening balance (e.g. 1.500.000)")} inputMode="decimal" />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_shared" defaultChecked /> {tr("Shared with household")}</label>
          <SubmitButton className={`${buttonClass} self-start`} pendingText={tr("Saving…")}>{tr("Save pocket")}</SubmitButton>
        </form>
      )}
    </main>
  );
}
