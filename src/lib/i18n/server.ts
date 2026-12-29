import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, makeT, resolveLocale, type Locale } from "./core";
import { ID } from "./messages-id";

export async function getLocale(): Promise<Locale> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return resolveLocale(c.get(LOCALE_COOKIE)?.value, h.get("accept-language"));
}

/** Translator for server components: `const t = await getT();` */
export async function getT() {
  const locale = await getLocale();
  return makeT(locale === "id" ? ID : null);
}

export async function getI18n() {
  const locale = await getLocale();
  return { locale, t: makeT(locale === "id" ? ID : null) };
}
