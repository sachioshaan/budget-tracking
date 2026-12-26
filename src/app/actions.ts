"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createHousehold(form: FormData) {
  const name = String(form.get("name") ?? "").trim() || "Our household";
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_household", { p_name: name });
  if (error) throw new Error(error.message);
  revalidatePath("/");
}

export async function joinHousehold(form: FormData) {
  const code = String(form.get("code") ?? "").trim();
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_household", { p_code: code });
  if (error) throw new Error(error.message);
  revalidatePath("/");
}
