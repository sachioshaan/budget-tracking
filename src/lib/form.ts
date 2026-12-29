import { redirect } from "next/navigation";
import { safePath, withParam } from "./paths";

export function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

/** Redirect back to `path` with an error banner message. */
export function failTo(path: string, message: string): never {
  redirect(withParam(path, "error", message));
}

export const inputClass =
  "rounded-md border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900";
export const buttonClass =
  "rounded-md border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700";

/** Where an error from this form should be shown: the page it came from (`error_to`), else `fallback`. */
export function failFor(form: FormData, fallback: string): (message: string) => never {
  const back = safePath(text(form, "error_to")) ?? fallback;
  return (m) => failTo(back, m);
}

/** After saving: go to `return_to` (when the form has one) with a "saved" note, otherwise stay. */
export function finishTo(form: FormData, saved = "1"): void {
  const to = safePath(text(form, "return_to"));
  if (to) redirect(withParam(to, "saved", saved));
}
