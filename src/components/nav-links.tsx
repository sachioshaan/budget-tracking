"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, NAV_GROUPS } from "@/lib/nav";
import { useT } from "@/components/i18n-provider";

const base = "block rounded-md px-3 py-2 text-sm";
const on = "bg-zinc-900 font-medium text-white dark:bg-white dark:text-zinc-900";
const off = "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800";

/** Desktop sidebar links with the current page highlighted. */
export function SidebarLinks() {
  const pathname = usePathname();
  const tr = useT();
  return (
    <>
      {NAV_GROUPS.map((g) => (
        <div key={g.title} className="mb-4">
          <p className="mb-1 px-3 text-xs font-medium uppercase tracking-wide text-zinc-500">{tr(g.title)}</p>
          {g.items.map((i) => (
            <Link key={i.href} href={i.href} aria-current={isActive(pathname, i.href) ? "page" : undefined}
              className={`${base} ${isActive(pathname, i.href) ? on : off}`}>
              {tr(i.label)}
            </Link>
          ))}
        </div>
      ))}
    </>
  );
}

const TABS = [
  { href: "/", label: "Home", icon: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/transactions", label: "Transactions", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/transactions/new", label: "Add", icon: "M12 5v14M5 12h14", primary: true },
  { href: "/budgets", label: "Budgets", icon: "M12 3a9 9 0 1 0 9 9h-9z M14 3.2A9 9 0 0 1 20.8 10H14z" },
  { href: "/more", label: "More", icon: "M5 12h.01M12 12h.01M19 12h.01" },
];

/** Phone bottom bar. The middle button jumps to quick add. */
export function BottomTabs() {
  const tr = useT();
  const pathname = usePathname();
  return (
    <nav aria-label={tr("Main")} className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/95">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map((t) => {
          const active = !t.primary && isActive(pathname, t.href);
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "font-medium text-zinc-900 dark:text-white" : "text-zinc-500"}`}>
                <span className={`grid h-8 w-8 place-items-center ${t.primary ? "rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" : ""}`}>
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={t.icon} /></svg>
                </span>
                {tr(t.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
