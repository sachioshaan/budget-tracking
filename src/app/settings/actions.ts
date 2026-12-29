"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { failTo, text } from "@/lib/form";

const fail = (m: string) => failTo("/settings", m);

async function household() {
  const supabase = await createClient();
  const { data } = await supabase.from("households").select("id").limit(1).single();
  if (!data) fail("No household found");
  return { supabase, hid: data!.id as string };
}

export async function updateHousehold(form: FormData) {
  const { supabase, hid } = await household();
  const name = text(form, "name");
  const day = Number(text(form, "month_start_day"));
  if (!name) fail("Name is required");
  const threshold = Number(text(form, "alert_threshold_pct") || 80);
  if (!Number.isInteger(day) || day < 1 || day > 28) fail("Month start day must be between 1 and 28");
  if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100) fail("The budget warning level must be between 1 and 100 percent");
  const { error } = await supabase.from("households").update({ name, month_start_day: day, alert_threshold_pct: threshold }).eq("id", hid);
  if (error) fail(error.message);
  revalidatePath("/", "layout");
}

export async function createInvite() {
  const { supabase, hid } = await household();
  const { error } = await supabase.rpc("create_invite", { p_household: hid });
  if (error) fail(error.message);
  revalidatePath("/settings");
}

export async function revokeInvite(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("household_invites").delete().eq("code", text(form, "code"));
  if (error) fail(error.message);
  revalidatePath("/settings");
}

export async function removeMember(form: FormData) {
  const { supabase, hid } = await household();
  const { error, data } = await supabase
    .from("household_members").delete()
    .eq("household_id", hid).eq("user_id", text(form, "user_id")).select("user_id");
  if (error) fail(error.message);
  if (!data?.length) fail("Could not remove that member (owners cannot be removed).");
  revalidatePath("/settings");
}

export async function leaveHousehold() {
  const { supabase, hid } = await household();
  const { data: user } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("household_members").delete()
    .eq("household_id", hid).eq("user_id", user.user!.id).select("user_id");
  if (error) fail(error.message);
  if (!data?.length) fail("The owner cannot leave the household.");
  redirect("/");
}
