"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { ACCOUNT_TYPES, type AccountType } from "./presets";
import { safePath, withParam } from "@/lib/paths";

async function householdId() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("households").select("id").limit(1).single();
  if (error || !data) fail("No household found");
  return { supabase, hid: data.id as string };
}

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function fail(message: string): never {
  redirect(`/accounts?error=${encodeURIComponent(message)}`);
}

/** Adds a top-level account, or a pocket when a parent is chosen (a pocket takes its parent's type). */
export async function addAccount(form: FormData) {
  const back = safePath(text(form, "error_to")) ?? "/accounts";
  const failHere = (m: string): never => redirect(withParam(back, "error", m));
  const { supabase, hid } = await householdId();
  const name = text(form, "name");
  const parent = text(form, "parent_id") || null;
  const opening = parseAmount(text(form, "opening") || "0");
  if (!name) failHere("Name is required");
  if (opening === null) failHere("Invalid opening balance");

  let type = text(form, "type") as AccountType;
  if (parent) {
    const { data: p } = await supabase
      .from("accounts").select("id,type").eq("id", parent).eq("household_id", hid).is("parent_id", null).maybeSingle();
    if (!p) failHere("Parent account not found");
    if (!type) type = p!.type as AccountType;
  }
  if (!ACCOUNT_TYPES.includes(type)) failHere("Invalid account type");

  const { data: user } = await supabase.auth.getUser();
  const { error } = await supabase.from("accounts").insert({
    household_id: hid,
    parent_id: parent,
    owner_id: user.user?.id,
    name,
    type,
    opening_balance: opening,
    external_ref: text(form, "external_ref") || null,
    is_shared: form.get("is_shared") === "on",
  });
  if (error) failHere(error.message);
  revalidatePath("/accounts");
  const to = safePath(text(form, "return_to"));
  if (to) redirect(withParam(to, "saved", parent ? "pocket" : "account"));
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
    .update({
      name, type, opening_balance: opening, is_shared: form.get("is_shared") === "on",
      external_ref: text(form, "external_ref") || null,
    })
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
