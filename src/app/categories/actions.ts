"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { failFor, finishTo } from "@/lib/form";

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function fail(message: string): never {
  redirect(`/categories?error=${encodeURIComponent(message)}`);
}

export async function addCategory(form: FormData) {
  const fail: (m: string) => never = failFor(form, "/categories");
  const supabase = await createClient();
  const kind = text(form, "kind");
  const name = text(form, "name");
  if (!name) fail("Name is required");
  if (kind !== "income" && kind !== "expense") fail("Invalid type");
  const { data: hh } = await supabase.from("households").select("id").limit(1).single();
  if (!hh) fail("No household found");
  const { error } = await supabase.from("categories").insert({ household_id: hh.id, kind, name });
  if (error) fail(error.code === "23505" ? `"${name}" already exists` : error.message);
  revalidatePath("/categories");
  finishTo(form);
}

export async function renameCategory(form: FormData) {
  const supabase = await createClient();
  const name = text(form, "name");
  if (!name) fail("Name is required");
  const { error } = await supabase.from("categories").update({ name }).eq("id", text(form, "id"));
  if (error) fail(error.code === "23505" ? `"${name}" already exists` : error.message);
  revalidatePath("/categories");
}

// Unused categories are deleted. Used ones are archived so past transactions keep their label.
export async function removeCategory(form: FormData) {
  const supabase = await createClient();
  const id = text(form, "id");
  const { count } = await supabase
    .from("transactions").select("id", { count: "exact", head: true }).eq("category_id", id);
  const { error } = count
    ? await supabase.from("categories").update({ archived: true }).eq("id", id)
    : await supabase.from("categories").delete().eq("id", id);
  if (error) fail(error.message);
  revalidatePath("/categories");
}
