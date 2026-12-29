import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { loadAlerts } from "@/lib/alert-data";
import { today } from "@/lib/period";
import { AlertList } from "@/components/alert-list";

export default async function AlertsPage() {
  const supabase = await createClient();
  const { alerts, thresholdPct } = await loadAlerts(supabase, today());
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Alerts</h1>
      {alerts.length === 0 ? (
        <p className="rounded-md bg-green-50 p-3 text-sm text-green-800">Nothing needs your attention right now.</p>
      ) : (
        <AlertList alerts={alerts} />
      )}
      <p className="text-xs text-zinc-500">
        Budgets warn you at {thresholdPct}% used (change it in <Link className="underline" href="/settings">Settings</Link>), when you are over,
        or when your pace points to going over. Also shown: recurring items due, deposits maturing within 7 days, and goals behind schedule.
        Alerts appear when you open the app; they are not sent as notifications.
      </p>
    </main>
  );
}
