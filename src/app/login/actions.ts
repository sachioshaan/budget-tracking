"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n/core";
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
  // Use the language saved on the account, if any.
  const { data: user } = await supabase.auth.getUser();
  if (user.user) {
    const { data: profile } = await supabase.from("profiles").select("locale").eq("id", user.user.id).maybeSingle();
    if (isLocale(profile?.locale)) (await cookies()).set(LOCALE_COOKIE, profile.locale, { maxAge: 60 * 60 * 24 * 365, path: "/", sameSite: "lax" });
  }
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
