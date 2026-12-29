import Link from "next/link";
import { NAV_GROUPS } from "@/lib/nav";
import { LanguageSwitch } from "@/components/language-switch";
import { InstallApp } from "@/components/install-app";
import { SubmitButton } from "@/components/submit-button";
import { getT } from "@/lib/i18n/server";

export default async function MorePage() {
  const tr = await getT();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{tr("More")}</h1>
      {NAV_GROUPS.filter((g) => g.title !== "Overview").map((g) => (
        <section key={g.title}>
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">{tr(g.title)}</h2>
          <ul className="overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800">
            {g.items.map((i) => (
              <li key={i.href} className="border-b border-zinc-200 last:border-b-0 dark:border-zinc-800">
                <Link href={i.href} className="flex items-center justify-between px-4 py-3 text-sm">
                  {tr(i.label)}<span aria-hidden="true" className="text-zinc-400">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-medium uppercase tracking-wide text-zinc-500">{tr("This device")}</h2>
        <InstallApp />
        <div className="flex items-center gap-3 text-sm"><span>{tr("Language")}</span><LanguageSwitch /></div>
        <form action="/auth/signout" method="post">
          <SubmitButton className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700">{tr("Sign out")}</SubmitButton>
        </form>
      </section>
    </main>
  );
}
