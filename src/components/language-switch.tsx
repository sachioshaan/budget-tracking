import { setLocale } from "@/app/locale/actions";
import { LOCALES } from "@/lib/i18n/core";
import { getLocale } from "@/lib/i18n/server";

/** EN / ID toggle. */
export async function LanguageSwitch() {
  const current = await getLocale();
  return (
    <form action={setLocale} className="inline-flex overflow-hidden rounded-md border border-zinc-300 text-sm dark:border-zinc-700" aria-label="Language">
      {LOCALES.map((l) => (
        <button key={l.code} name="locale" value={l.code} title={l.label} aria-pressed={current === l.code}
          className={`px-3 py-1 ${current === l.code ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : ""}`}>
          {l.code.toUpperCase()}
        </button>
      ))}
    </form>
  );
}
