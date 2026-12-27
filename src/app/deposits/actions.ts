"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { failTo, text } from "@/lib/form";

const fail = (m: string) => failTo("/deposits", m);
const STATUSES = ["active", "matured", "closed"];

function read(form: FormData) {
  const principal = parseAmount(text(form, "principal"));
  const rate = Number(text(form, "rate").replace(",", "."));
  const start = text(form, "start") || null;
  const maturity = text(form, "maturity");
  const status = text(form, "status") || "active";
  const name = text(form, "name");
  if (!name) fail("Name is required");
  if (principal === null || principal <= 0) fail("Principal must be a positive amount");
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) fail("Interest rate must be between 0 and 100");
  if (!maturity) fail("Maturity date is required");
  if (start && start > maturity) fail("Maturity date must be after the start date");
  if (!STATUSES.includes(status)) fail("Invalid status");
  return {
    name,
    principal,
    interest_rate_pct: rate,
    start_date: start,
    maturity_date: maturity,
    auto_renew: form.get("auto_renew") === "on",
    status,
  };
}

export async function addDeposit(form: FormData) {
  const supabase = await createClient();
  const account_id = text(form, "account_id");
  if (!account_id) fail("Choose an account");
  const { error } = await supabase.from("deposits").insert({ account_id, ...read(form) });
  if (error) fail(error.message);
  revalidatePath("/deposits");
}

export async function updateDeposit(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("deposits").update(read(form)).eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/deposits");
}

export async function deleteDeposit(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("deposits").delete().eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/deposits");
}
