import type { SupabaseClient } from "@supabase/supabase-js";
import { ACCOUNT_TYPES, type AccountType } from "@/app/accounts/presets";
import { parseAmount } from "@/lib/money";
import { text } from "@/lib/form";

export const NEW_ACCOUNT = "__new__";

/**
 * Returns the account id chosen in `field`. When the user picked "Add new account"
 * the account is created first from the `${field}__new_*` inputs.
 */
export async function resolveAccountId(
  supabase: SupabaseClient,
  hid: string,
  uid: string | undefined,
  form: FormData,
  field: string,
  fail: (message: string) => never,
): Promise<string> {
  const chosen = text(form, field);
  if (!chosen) fail("Choose an account");
  if (chosen !== NEW_ACCOUNT) return chosen;

  const name = text(form, `${field}__new_name`);
  const type = text(form, `${field}__new_type`) as AccountType;
  const parent = text(form, `${field}__new_parent`) || null;
  const opening = parseAmount(text(form, `${field}__new_opening`) || "0");
  if (!name) fail("Name the new account");
  if (!ACCOUNT_TYPES.includes(type)) fail("Choose a type for the new account");
  if (opening === null) fail("Invalid opening balance for the new account");

  if (parent) {
    const { data } = await supabase
      .from("accounts").select("id").eq("id", parent).eq("household_id", hid).is("parent_id", null).maybeSingle();
    if (!data) fail("Parent account not found");
  }
  const { data, error } = await supabase.from("accounts").insert({
    household_id: hid, owner_id: uid, parent_id: parent, name, type, opening_balance: opening,
  }).select("id").single();
  if (error || !data) fail(error?.message ?? "Could not create the account");
  return data!.id as string;
}
