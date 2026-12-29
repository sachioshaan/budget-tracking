// Translation without a framework. The English text is the key: t("Transactions").
// Placeholders look like {name}. English needs no dictionary; other languages supply one.

export type Locale = "en" | "id";
export const LOCALES: { code: Locale; label: string }[] = [{ code: "en", label: "English" }, { code: "id", label: "Bahasa Indonesia" }];
export const LOCALE_COOKIE = "locale";

export type Vars = Record<string, string | number>;
export type Dict = Record<string, string>;

const fill = (text: string, vars?: Vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Turns "Delete {name}? Done." into a regex that captures the {name} part. */
function templateRegex(key: string): RegExp {
  const parts = key.split(/\{\w+\}/).map(escapeRe);
  return new RegExp(`^${parts.join("(.+?)")}$`, "s");
}

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "id";
}

/** Cookie wins; otherwise the browser language (Indonesian browsers get Indonesian). */
export function resolveLocale(cookie: string | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(cookie)) return cookie;
  return /^\s*id\b/i.test(acceptLanguage ?? "") ? "id" : "en";
}

export function makeT(dict: Dict | null) {
  // Messages built at run time (e.g. "\"x\" already exists") are matched against template keys.
  const templates = dict
    ? Object.keys(dict).filter((k) => /\{\w+\}/.test(k)).map((k) => ({ key: k, re: templateRegex(k), names: [...k.matchAll(/\{(\w+)\}/g)].map((m) => m[1]) }))
    : [];

  return function t(text: string, vars?: Vars): string {
    if (!dict) return fill(text, vars);
    const direct = dict[text];
    if (direct !== undefined) return fill(direct, vars);
    // Not a known key: it may be a finished sentence produced from a template.
    for (const tpl of templates) {
      const m = text.match(tpl.re);
      if (m) {
        const found: Vars = {};
        tpl.names.forEach((n, i) => { found[n] = m[i + 1]; });
        return fill(dict[tpl.key], found);
      }
    }
    return fill(text, vars);
  };
}

export type T = ReturnType<typeof makeT>;

/** "1 day" / "2 days" style choice. Indonesian has no plural, so both forms may share one entry. */
export function plural(t: T, n: number, one: string, other: string, vars?: Vars): string {
  return t(n === 1 ? one : other, { n, ...vars });
}

const MONTHS_ID: Record<string, string> = {
  January: "Januari", February: "Februari", March: "Maret", April: "April", May: "Mei", June: "Juni",
  July: "Juli", August: "Agustus", September: "September", October: "Oktober", November: "November", December: "Desember",
};
/** "December 2026" -> "Desember 2026" in Indonesian. */
export function localizeMonths(text: string, locale: Locale): string {
  return locale === "id" ? text.replace(/\b[A-Z][a-z]+\b/g, (m) => MONTHS_ID[m] ?? m) : text;
}
