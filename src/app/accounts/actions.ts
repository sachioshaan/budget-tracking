"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { ACCOUNT_TYPES, PRESET, type AccountType } from "./presets";

async function householdId() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("households").select("id").limit(1).single();
  if (error || !data) fail("No household found");
  return { supabase, hid: data.id as string };
}

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export async function addAccount(form: FormData) {
  const { supabase, hid } = await householdId();
  const name = text(form, "name");
  const type = text(form, "type") as AccountType;
  const parent = text(form, "parent_id") || null;
  const opening = parseAmount(text(form, "opening") || "0");
  if (!name) fail("Name is required");
  if (!ACCOUNT_TYPES.includes(type)) fail("Invalid account type");
  if (opening === null) fail("Invalid opening balance");

  const { data: user } = await supabase.auth.getUser();
  const { error } = await supabase.from("accounts").insert({
    household_id: hid,
    parent_id: parent,
    owner_id: user.user?.id,
    name,
    type,
    opening_balance: opening,
    is_shared: form.get("is_shared") === "on",
  });
  if (error) fail(error.message);
  revalidatePath("/accounts");
}

function fail(message: string): never {
  redirect(`/accounts?error=${encodeURIComponent(message)}`);
}

export async function updateAccount(form: FormData) {
  const { supabase } = await householdId();
  const id = text(form, "id");
  const name = text(form, "name");
  const type = text(form, "type") as AccountType;
  const opening = parseAmount(text(form, "opening") || "0");
  if (!name) fail("Name is required");
  if (!ACCOUNT_TYPES.includes(type)) fail("Invalid account type");
  if (opening === null) fail("Invalid opening balance");

  const { error } = await supabase
    .from("accounts")
    .update({ name, type, opening_balance: opening, is_shared: form.get("is_shared") === "on" })
    .eq("id", id);
  if (error) fail(error.message);
  revalidatePath("/accounts");
}

export async function archiveAccount(form: FormData) {
  const { supabase } = await householdId();
  const { error } = await supabase.from("accounts").update({ archived: true }).eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/accounts");
}

// Deletes only an empty account: no pockets and no transactions. Otherwise the
// user is told to move the money or archive, so balances never silently change.
export async function deleteAccount(form: FormData) {
  const { supabase } = await householdId();
  const id = text(form, "id");

  const { count: pockets } = await supabase
    .from("accounts").select("id", { count: "exact", head: true }).eq("parent_id", id);
  if (pockets) fail("Delete or move its pockets first.");

  const { count: txns } = await supabase
    .from("transactions").select("id", { count: "exact", head: true }).eq("account_id", id);
  if (txns) fail(`This account has ${txns} transaction(s). Archive it instead to keep your history.`);

  const { error } = await supabase.from("accounts").delete().eq("id", id);
  if (error) fail(error.message);
  revalidatePath("/accounts");
}

export async function applyPreset() {
  const { supabase, hid } = await householdId();
  const { count } = await supabase
    .from("accounts").select("id", { count: "exact", head: true }).eq("household_id", hid);
  if (count) fail("Accounts already exist; preset skipped");

  const { data: user } = await supabase.auth.getUser();
  const owner_id = user.user?.id;

  for (const p of PRESET) {
    const opening = p.deposits?.reduce((sum, d) => sum + d.principal, 0) ?? 0;
    const { data: acc, error } = await supabase
      .from("accounts")
      .insert({ household_id: hid, owner_id, name: p.name, type: p.type, opening_balance: opening })
      .select("id").single();
    if (error || !acc) fail(error?.message ?? "Insert failed");

    if (p.pockets?.length) {
      const { error: e2 } = await supabase.from("accounts").insert(
        p.pockets.map((name) => ({
          household_id: hid, owner_id, parent_id: acc.id, name, type: p.type,
        })),
      );
      if (e2) fail(e2.message);
    }
    if (p.deposits?.length) {
      const { error: e3 } = await supabase.from("deposits").insert(
        p.deposits.map((d) => ({
          account_id: acc.id, name: d.name, principal: d.principal,
          interest_rate_pct: d.rate, start_date: d.start, maturity_date: d.maturity,
        })),
      );
      if (e3) fail(e3.message);
    }
  }
  revalidatePath("/accounts");
}
