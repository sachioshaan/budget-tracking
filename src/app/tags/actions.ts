"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { failFor, failTo, finishTo, text } from "@/lib/form";

const fail = (m: string) => failTo("/tags", m);
const clean = (s: string) => s.replace(/^#/, "").trim();

export async function addTag(form: FormData) {
  const fail = failFor(form, "/tags");
  const supabase = await createClient();
  const name = clean(text(form, "name"));
  if (!name) fail("Name is required");
  const { data: hh } = await supabase.from("households").select("id").limit(1).single();
  if (!hh) fail("No household found");
  const { error } = await supabase.from("tags").insert({ household_id: hh!.id, name });
  if (error) fail(error.code === "23505" ? `"${name}" already exists` : error.message);
  revalidatePath("/tags");
  finishTo(form);
}

export async function renameTag(form: FormData) {
  const supabase = await createClient();
  const name = clean(text(form, "name"));
  if (!name) fail("Name is required");
  const { error } = await supabase.from("tags").update({ name }).eq("id", text(form, "id"));
  if (error) fail(error.code === "23505" ? `"${name}" already exists` : error.message);
  revalidatePath("/tags");
}

// Deleting a tag only removes the label from transactions; the transactions stay.
export async function deleteTag(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("tags").delete().eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/tags");
}
