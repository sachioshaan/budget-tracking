import { redirect } from "next/navigation";
import { withParam } from "./paths";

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
