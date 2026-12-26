"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function field(form: FormData, name: string) {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
}

export async function signIn(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: field(form, "email"),
    password: field(form, "password"),
  });
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  redirect("/");
}

export async function signUp(form: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: field(form, "email"),
    password: field(form, "password"),
    options: { data: { display_name: field(form, "name") || undefined } },
  });
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  // With email confirmation on, no session is returned until the link is clicked.
  if (!data.session) redirect("/login?message=Check your email to confirm your account");
  redirect("/");
}
