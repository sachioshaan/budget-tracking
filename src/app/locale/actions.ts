"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n/core";

/** Remembers the language on this device and, when signed in, on the account. */
export async function setLocale(form: FormData) {
  const value = form.get("locale");
  if (!isLocale(value)) return;
  (await cookies()).set(LOCALE_COOKIE, value, { maxAge: 60 * 60 * 24 * 365, path: "/", sameSite: "lax" });
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) await supabase.from("profiles").update({ locale: value }).eq("id", data.user.id);
  } catch { /* the cookie is enough */ }
  revalidatePath("/", "layout");
}
