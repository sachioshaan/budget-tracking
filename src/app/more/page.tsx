import Link from "next/link";
import { NAV_GROUPS } from "@/lib/nav";
import { InstallApp } from "@/components/install-app";
import { SubmitButton } from "@/components/submit-button";

export default function MorePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">More</h1>
      {NAV_GROUPS.filter((g) => g.title !== "Overview").map((g) => (
        <section key={g.title}>
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">{g.title}</h2>
          <ul className="overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800">
            {g.items.map((i) => (
              <li key={i.href} className="border-b border-zinc-200 last:border-b-0 dark:border-zinc-800">
                <Link href={i.href} className="flex items-center justify-between px-4 py-3 text-sm">
                  {i.label}<span aria-hidden="true" className="text-zinc-400">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-medium uppercase tracking-wide text-zinc-500">This device</h2>
        <InstallApp />
        <form action="/auth/signout" method="post">
          <SubmitButton className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700">Sign out</SubmitButton>
        </form>
      </section>
    </main>
  );
}
