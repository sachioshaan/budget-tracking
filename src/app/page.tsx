import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createHousehold, joinHousehold } from "./actions";

export default async function Home() {
  const supabase = await createClient();
  const { data: households } = await supabase.from("households").select("id, name, currency, month_start_day");
  const household = households?.[0];
  const input = "rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Budget Tracker</h1>
        <form action="/auth/signout" method="post">
          <button className="text-sm underline">Sign out</button>
        </form>
      </header>

      {household ? (
        <section>
          <h2 className="text-lg font-medium">{household.name}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {household.currency} · month starts on day {household.month_start_day}
          </p>
          <nav className="mt-4 flex flex-wrap gap-x-4 gap-y-2 underline">
            <Link href="/transactions">Transactions</Link>
            <Link href="/import">Import</Link>
            <Link href="/accounts">Accounts</Link>
            <Link href="/categories">Categories</Link>
            <Link href="/tags">Tags</Link>
            <Link href="/deposits">Deposits</Link>
            <Link href="/settings">Settings</Link>
          </nav>
        </section>
      ) : (
        <>
          <form action={createHousehold} className="flex flex-col gap-3">
            <h2 className="text-lg font-medium">Create a household</h2>
            <input className={input} name="name" placeholder="e.g. Home" />
            <button className="rounded-md bg-zinc-900 px-3 py-2 text-white dark:bg-white dark:text-zinc-900">Create</button>
          </form>
          <form action={joinHousehold} className="flex flex-col gap-3">
            <h2 className="text-lg font-medium">Or join with an invite code</h2>
            <input className={input} name="code" placeholder="Invite code" required />
            <button className="rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700">Join</button>
          </form>
        </>
      )}
    </main>
  );
}
