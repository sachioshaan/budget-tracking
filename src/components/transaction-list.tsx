"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteTransactions } from "@/app/transactions/actions";
import { useT } from "@/components/i18n-provider";
import { Spinner } from "@/components/submit-button";
import { formatAmount } from "@/lib/money";

export type ListRow = {
  id: string;
  title: string;
  subtitle: string;
  amount: number;
  tone: "income" | "expense" | "neutral";
  isTransfer: boolean;
};

const TONE = { income: "text-green-700", expense: "text-red-700", neutral: "text-zinc-600" };

/** The transaction list with tick boxes, so several can be deleted at once. */
export function TransactionList({ rows, empty }: { rows: ListRow[]; empty: React.ReactNode }) {
  const tr = useT();
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const ids = rows.map((r) => r.id);
  const allPicked = ids.length > 0 && ids.every((id) => picked.has(id));
  const hasTransfer = rows.some((r) => picked.has(r.id) && r.isTransfer);

  const toggle = (id: string) => {
    setConfirming(false);
    setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const toggleAll = () => { setConfirming(false); setPicked(allPicked ? new Set() : new Set(ids)); };

  function remove() {
    start(async () => {
      const res = await deleteTransactions([...picked]);
      if (res.ok) {
        setMessage({ ok: true, text: tr("Deleted {n} transaction(s).", { n: res.count }) });
        setPicked(new Set()); setConfirming(false);
        router.refresh();
      } else {
        setMessage({ ok: false, text: tr(res.error) });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`rounded-md p-3 text-sm ${message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{message.text}</p>
      )}

      {rows.length > 0 && (
        <label className="flex items-center gap-3 px-1 text-xs text-zinc-600 dark:text-zinc-400">
          <input type="checkbox" checked={allPicked} onChange={toggleAll} />
          {tr("Select all on this page")}
        </label>
      )}

      <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
        {rows.map((r) => (
          <li key={r.id} className={`flex items-start gap-3 ${picked.has(r.id) ? "bg-zinc-50 dark:bg-zinc-900" : ""}`}>
            <input
              type="checkbox" className="mt-3 shrink-0" checked={picked.has(r.id)} onChange={() => toggle(r.id)}
              aria-label={tr("Select {name}", { name: r.title })}
            />
            <Link href={`/transactions/${r.id}`} className="flex min-w-0 flex-1 items-start justify-between gap-3 py-2 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900">
              <span className="flex min-w-0 flex-col break-words">
                <span>{r.title}</span>
                <span className="text-xs text-zinc-500">{r.subtitle}</span>
              </span>
              <span className={`shrink-0 ${TONE[r.tone]}`}>{formatAmount(r.amount)}</span>
            </Link>
          </li>
        ))}
        {rows.length === 0 && <li className="py-6 text-center text-sm text-zinc-500">{empty}</li>}
      </ul>

      {picked.size > 0 && (
        <div role="region" aria-label={tr("Selected transactions")}
          className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-md border border-zinc-300 bg-white/95 p-3 text-sm shadow-lg backdrop-blur md:bottom-4 dark:border-zinc-700 dark:bg-zinc-900/95">
          {!confirming ? (
            <>
              <span className="font-medium">{tr("{n} selected", { n: picked.size })}</span>
              <button type="button" className="rounded-md bg-red-600 px-3 py-1 text-white" onClick={() => setConfirming(true)}>{tr("Delete")}</button>
              <button type="button" className="underline" onClick={() => setPicked(new Set())}>{tr("Clear selection")}</button>
            </>
          ) : (
            <>
              <span className="w-full">
                {tr("Delete {n} transaction(s)? Account balances will change.", { n: picked.size })}
                {hasTransfer && ` ${tr("A transfer is removed on both sides.")}`}
              </span>
              <button type="button" disabled={pending} className="inline-flex items-center gap-2 rounded-md bg-red-600 px-3 py-1 text-white disabled:opacity-60" onClick={remove}>
                {pending && <Spinner />}{pending ? tr("Deleting…") : tr("Yes, delete")}
              </button>
              <button type="button" disabled={pending} className="underline" onClick={() => setConfirming(false)}>{tr("Cancel")}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
