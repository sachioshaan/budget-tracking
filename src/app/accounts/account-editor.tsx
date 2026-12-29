import { SubmitButton } from "@/components/submit-button";
import { deleteAccount, archiveAccount, updateAccount } from "./actions";
import { ACCOUNT_TYPES } from "./presets";
import { getT } from "@/lib/i18n/server";

type Props = {
  id: string;
  name: string;
  type: string;
  isShared: boolean;
  opening: number; // hundredths
  externalRef: string | null;
};

const input = "rounded-md border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900";

export async function AccountEditor({ id, name, type, isShared, opening, externalRef }: Props) {
  const tr = await getT();
  return (
    <details className="w-full">
      <summary className="cursor-pointer text-xs underline">{tr("edit")}</summary>
      <div className="mt-2 flex flex-col gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
        <form action={updateAccount} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={id} />
          <label className="flex flex-col text-xs">{tr("Name")}<input className={input} name="name" defaultValue={name} required />
          </label>
          <label className="flex flex-col text-xs">{tr("Type")}<select className={input} name="type" defaultValue={type}>
              {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{tr(t.replace("_", " "))}</option>)}
            </select>
          </label>
          <label className="flex flex-col text-xs">{tr("Opening balance")}<input className={input} name="opening" defaultValue={opening / 100} />
          </label>
          <label className="flex flex-col text-xs">{tr("Account number on statements (optional, used to match imports)")}<input className={input} name="external_ref" defaultValue={externalRef ?? ""} />
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" name="is_shared" defaultChecked={isShared} />  {tr("Shared with household")}</label>
          <SubmitButton className="self-start rounded-md border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700">{tr("Save")}</SubmitButton>
        </form>
        <div className="flex gap-4 text-xs">
          <form action={archiveAccount}>
            <input type="hidden" name="id" value={id} />
            <SubmitButton className="underline">{tr("Archive")}</SubmitButton>
          </form>
          <details>
            <summary className="cursor-pointer text-red-600 underline">{tr("Delete")}</summary>
            <form action={deleteAccount} className="mt-1">
              <input type="hidden" name="id" value={id} />
              <p className="mb-1">{tr("Permanently delete {name}? Only works if it has no pockets or transactions.", { name })}</p>
              <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-white">{tr("Yes, delete")}</SubmitButton>
            </form>
          </details>
        </div>
      </div>
    </details>
  );
}
