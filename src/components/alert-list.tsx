import Link from "next/link";
import type { Alert } from "@/lib/alerts";

const STYLE = {
  high: "border-red-400 bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-100",
  medium: "border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
  info: "border-zinc-300 bg-zinc-50 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100",
};

export function AlertList({ alerts }: { alerts: Alert[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {alerts.map((a) => (
        <li key={a.id}>
          <Link href={a.href} className={`block rounded-md border p-3 text-sm ${STYLE[a.severity]}`}>
            <span className="font-medium">{a.title}</span>
            <span className="block text-xs opacity-80">{a.detail}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
