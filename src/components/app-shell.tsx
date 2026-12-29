import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BottomTabs, SidebarLinks } from "@/components/nav-links";
import { LanguageSwitch } from "@/components/language-switch";
import { SyncOfflineQueue } from "@/components/sync-offline-queue";
import { getT } from "@/lib/i18n/server";

/** Navigation around every signed-in page: a sidebar on large screens, a bottom bar on phones. */
export async function AppShell({ children }: { children: React.ReactNode }) {
  const tr = await getT();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return <>{children}</>;

  return (
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-200 p-4 md:flex dark:border-zinc-800">
        <Link href="/" className="mb-6 px-3 text-lg font-semibold">{tr("Budget Tracker")}</Link>
        <div className="flex-1 overflow-y-auto"><SidebarLinks /></div>
        <div className="mb-2 px-3"><LanguageSwitch /></div>
        <form action="/auth/signout" method="post">
          <button className="w-full rounded-md px-3 py-2 text-left text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800">{tr("Sign out")}</button>
        </form>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">{children}</div>
      <BottomTabs />
      <SyncOfflineQueue />
    </div>
  );
}
