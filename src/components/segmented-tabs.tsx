import Link from "next/link";

export type Tab = { href: string; label: string; active: boolean };

/** Pick one option first; each choice is a link, so the page can be shared and the back button works. */
export function SegmentedTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  return (
    <nav aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-zinc-100 p-1 text-sm dark:bg-zinc-800">
      {tabs.map((t) => (
        <Link
          key={t.href} href={t.href} aria-current={t.active ? "page" : undefined}
          className={`rounded-md px-2 py-2 text-center ${t.active ? "bg-white font-medium shadow-sm dark:bg-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
