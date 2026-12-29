// Small helpers for the "go back to where you came from" fields on forms.

/**
 * Accepts only a path inside this app. A form field is user input, so a value like
 * "//evil.example" or "https://evil.example" must never become a redirect target.
 */
export function safePath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const p = raw.trim();
  if (p.length > 200 || !p.startsWith("/") || p.startsWith("//") || p.includes("\\")) return null;
  if (/[\u0000-\u001f\u007f]/.test(p)) return null;
  return p;
}

/** Adds or replaces one query parameter on a path. */
export function withParam(path: string, key: string, value: string): string {
  const [base, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.set(key, value);
  return `${base}?${params.toString()}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids for a bulk action: unique, valid, and a sane number of them. */
export function cleanIds(ids: unknown, max = 500): string[] | null {
  if (!Array.isArray(ids)) return null;
  const unique = [...new Set(ids.filter((x): x is string => typeof x === "string"))];
  if (unique.length === 0 || unique.length > max || unique.some((x) => !UUID.test(x))) return null;
  return unique;
}
