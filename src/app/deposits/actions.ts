"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { failFor, failTo, finishTo, text } from "@/lib/form";
import { resolveAccountId } from "@/lib/accounts";

type Fail = (message: string) => never;
const defaultFail: Fail = (m) => failTo("/deposits", m);
const fail = defaultFail;
const STATUSES = ["active", "matured", "closed"];

function read(form: FormData, fail: Fail = defaultFail) {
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
  const fail = failFor(form, "/deposits");
  const supabase = await createClient();
  const { data: hh } = await supabase.from("households").select("id").limit(1).single();
  if (!hh) fail("No household found");
  const { data: user } = await supabase.auth.getUser();
  const fields = read(form, fail);
  const account_id = await resolveAccountId(supabase, hh!.id, user.user?.id, form, "account_id", fail);
  const { error } = await supabase.from("deposits").insert({ account_id, ...fields });
  if (error) fail(error.message);
  revalidatePath("/deposits");
  finishTo(form);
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
