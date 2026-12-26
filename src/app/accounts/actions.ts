"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { ACCOUNT_TYPES, PRESET, type AccountType } from "./presets";

async function householdId() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("households").select("id").limit(1).single();
  if (error || !data) throw new Error("No household found");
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
  if (!name) throw new Error("Name is required");
  if (!ACCOUNT_TYPES.includes(type)) throw new Error("Invalid account type");
  if (opening === null) throw new Error("Invalid opening balance");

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
  if (error) throw new Error(error.message);
  revalidatePath("/accounts");
}

export async function setOpeningBalance(form: FormData) {
  const { supabase } = await householdId();
  const id = text(form, "id");
  const opening = parseAmount(text(form, "opening"));
  if (opening === null) throw new Error("Invalid amount");
  const { error } = await supabase.from("accounts").update({ opening_balance: opening }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/accounts");
}

export async function archiveAccount(form: FormData) {
  const { supabase } = await householdId();
  const { error } = await supabase.from("accounts").update({ archived: true }).eq("id", text(form, "id"));
  if (error) throw new Error(error.message);
  revalidatePath("/accounts");
}

export async function applyPreset() {
  const { supabase, hid } = await householdId();
  const { count } = await supabase
    .from("accounts").select("id", { count: "exact", head: true }).eq("household_id", hid);
  if (count) throw new Error("Accounts already exist; preset skipped");

  const { data: user } = await supabase.auth.getUser();
  const owner_id = user.user?.id;

  for (const p of PRESET) {
    const opening = p.deposits?.reduce((sum, d) => sum + d.principal, 0) ?? 0;
    const { data: acc, error } = await supabase
      .from("accounts")
      .insert({ household_id: hid, owner_id, name: p.name, type: p.type, opening_balance: opening })
      .select("id").single();
    if (error || !acc) throw new Error(error?.message ?? "Insert failed");

    if (p.pockets?.length) {
      const { error: e2 } = await supabase.from("accounts").insert(
        p.pockets.map((name) => ({
          household_id: hid, owner_id, parent_id: acc.id, name, type: p.type,
        })),
      );
      if (e2) throw new Error(e2.message);
    }
    if (p.deposits?.length) {
      const { error: e3 } = await supabase.from("deposits").insert(
        p.deposits.map((d) => ({
          account_id: acc.id, name: d.name, principal: d.principal,
          interest_rate_pct: d.rate, start_date: d.start, maturity_date: d.maturity,
        })),
      );
      if (e3) throw new Error(e3.message);
    }
  }
  revalidatePath("/accounts");
}
