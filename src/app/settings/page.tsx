import { SubmitButton } from "@/components/submit-button";
import { createClient } from "@/lib/supabase/server";
import { buttonClass, inputClass } from "@/lib/form";
import {
  createInvite, leaveHousehold, removeMember, revokeInvite, updateHousehold,
} from "./actions";
import { getT } from "@/lib/i18n/server";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const tr = await getT();
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: user } = await supabase.auth.getUser();
  const me = user.user?.id;
  const { data: household } = await supabase
    .from("households").select("id,name,currency,month_start_day,alert_threshold_pct").limit(1).single();
  if (!household) return <main className="p-6">{tr("Create a household first.")}</main>;

  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase.from("household_members").select("user_id,role,joined_at").eq("household_id", household.id),
    supabase.from("household_invites").select("code,expires_at,used_at").eq("household_id", household.id)
      .is("used_at", null).gt("expires_at", new Date().toISOString()),
  ]);
  const ids = (members ?? []).map((m) => m.user_id as string);
  const { data: profiles } = await supabase.from("profiles").select("id,display_name").in("id", ids);
  const nameOf = new Map((profiles ?? []).map((p) => [p.id as string, p.display_name as string]));
  const iAmOwner = (members ?? []).some((m) => m.user_id === me && m.role === "owner");

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{tr("Settings")}</h1>
      </header>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(error)}</p>}

      <section>
        <h2 className="mb-2 font-medium">{tr("Household")}</h2>
        <form action={updateHousehold} className="flex flex-col gap-2">
          <label className="flex flex-col text-xs">{tr("Name")}<input className={inputClass} name="name" defaultValue={household.name} required />
          </label>
          <label className="flex flex-col text-xs">{tr("Budget month starts on day (1-28)")}<input className={inputClass} name="month_start_day" type="number" min={1} max={28} defaultValue={household.month_start_day} required />
          </label>
          <label className="flex flex-col text-xs">{tr("Warn me when a budget reaches this percent used (1-100)")}<input className={inputClass} name="alert_threshold_pct" type="number" min={1} max={100} defaultValue={household.alert_threshold_pct} required />
          </label>
          <p className="text-xs text-zinc-500">
            {tr("Currency: {currency}. Each account has its own currency on the Accounts page.", { currency: household.currency })}
          </p>
          <SubmitButton className={`${buttonClass} self-start`}>{tr("Save")}</SubmitButton>
        </form>
      </section>

      <section>
        <h2 className="mb-2 font-medium">{tr("Members")}</h2>
        <ul className="flex flex-col gap-2">
          {(members ?? []).map((m) => (
            <li key={m.user_id} className="flex items-center justify-between text-sm">
              <span>{nameOf.get(m.user_id) ?? "Member"} <span className="text-xs text-zinc-500">{m.role}{m.user_id === me ? " · you" : ""}</span></span>
              {iAmOwner && m.user_id !== me && (
                <details>
                  <summary className="cursor-pointer text-xs text-red-600 underline">{tr("Remove")}</summary>
                  <form action={removeMember} className="mt-1">
                    <input type="hidden" name="user_id" value={m.user_id} />
                    <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-xs text-white">{tr("Yes, remove")}</SubmitButton>
                  </form>
                </details>
              )}
              {m.user_id === me && m.role === "member" && (
                <details>
                  <summary className="cursor-pointer text-xs text-red-600 underline">{tr("Leave")}</summary>
                  <form action={leaveHousehold} className="mt-1">
                    <SubmitButton className="rounded-md bg-red-600 px-2 py-1 text-xs text-white">{tr("Yes, leave")}</SubmitButton>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 font-medium">{tr("Invite your partner")}</h2>
        <p className="mb-2 text-xs text-zinc-500">
          {tr("Send the code. After signing up, your partner pastes it under \"Join with an invite code\" on Home. Codes work once and expire after 7 days.")}</p>
        <ul className="mb-2 flex flex-col gap-1">
          {(invites ?? []).map((i) => (
            <li key={i.code} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <code className="select-all rounded bg-zinc-100 px-2 py-1 dark:bg-zinc-800">{i.code}</code>
              <span className="text-xs text-zinc-500">{tr("expires {date}", { date: new Date(i.expires_at).toLocaleDateString("en-CA") })}</span>
              <form action={revokeInvite}>
                <input type="hidden" name="code" value={i.code} />
                <SubmitButton className="text-xs text-red-600 underline">{tr("Revoke")}</SubmitButton>
              </form>
            </li>
          ))}
          {(invites ?? []).length === 0 && <li className="text-sm text-zinc-500">{tr("No active invites.")}</li>}
        </ul>
        <form action={createInvite}>
          <SubmitButton className={buttonClass}>{tr("Create invite code")}</SubmitButton>
        </form>
      </section>
    </main>
  );
}
