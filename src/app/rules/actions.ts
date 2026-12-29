"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { failFor, failTo, finishTo, text } from "@/lib/form";
import { categoryFor, type CategoryRule } from "@/lib/categorize";
import { fetchAll } from "@/lib/fetch-all";

type Fail = (message: string) => never;
const defaultFail: Fail = (m) => failTo("/rules", m);
const fail = defaultFail;
const UUID = /^[0-9a-f-]{36}$/i;

async function household() {
  const supabase = await createClient();
  const { data } = await supabase.from("households").select("id").limit(1).single();
  if (!data) fail("No household found");
  return { supabase, hid: data!.id as string };
}

function read(form: FormData, fail: Fail = defaultFail) {
  const pattern = text(form, "pattern");
  const category = text(form, "category_id");
  if (pattern.length < 2) fail("The text to look for needs at least 2 characters");
  if (pattern.length > 80) fail("The text to look for is too long");
  if (!UUID.test(category)) fail("Choose a category");
  return { pattern, category_id: category, priority: Math.trunc(Number(text(form, "priority") || 0)) || 0 };
}

const dup = (p: string) => `A rule for "${p}" already exists. Edit that one instead.`;

export async function addCategoryRule(form: FormData) {
  const fail = failFor(form, "/rules");
  const { supabase, hid } = await household();
  const r = read(form, fail);
  const { error } = await supabase.from("category_rules").insert({ household_id: hid, ...r });
  if (error) fail(error.code === "23505" ? dup(r.pattern) : error.message);
  revalidatePath("/rules");
  finishTo(form);
}

export async function updateCategoryRule(form: FormData) {
  const { supabase } = await household();
  const r = read(form);
  const { error } = await supabase.from("category_rules")
    .update({ ...r, active: form.get("active") === "on" }).eq("id", text(form, "id"));
  if (error) fail(error.code === "23505" ? dup(r.pattern) : error.message);
  revalidatePath("/rules");
}

export async function deleteCategoryRule(form: FormData) {
  const { supabase } = await household();
  const { error } = await supabase.from("category_rules").delete().eq("id", text(form, "id"));
  if (error) fail(error.message);
  revalidatePath("/rules");
}

/** Categorizes transactions that have no category yet. Anything you already categorized is left alone. */
export async function applyCategoryRules() {
  const { supabase } = await household();
  const [{ data: rules }, { data: cats }] = await Promise.all([
    supabase.from("category_rules").select("id,pattern,category_id,priority,active"),
    supabase.from("categories").select("id,kind"),
  ]);
  const rows = await fetchAll<{ id: string; kind: "income" | "expense"; merchant: string | null; notes: string | null }>((a, b) =>
    supabase.from("transactions").select("id,kind,merchant,notes").is("category_id", null)
      .in("kind", ["income", "expense"]).order("occurred_on").order("id").range(a, b));

  const byCategory = new Map<string, string[]>();
  for (const t of rows) {
    const c = categoryFor((rules ?? []) as CategoryRule[], cats ?? [], `${t.merchant ?? ""} ${t.notes ?? ""}`, t.kind);
    if (c) byCategory.set(c, [...(byCategory.get(c) ?? []), t.id]);
  }
  let done = 0;
  for (const [category, ids] of byCategory) {
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const { error } = await supabase.from("transactions").update({ category_id: category }).in("id", chunk);
      if (error) fail(error.message);
      done += chunk.length;
    }
  }
  revalidatePath("/", "layout");
  redirect(`/rules?ok=${encodeURIComponent(`Categorized ${done} transaction(s).`)}`);
}
