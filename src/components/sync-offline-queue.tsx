"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { syncOfflineEntry, type OfflineEntry } from "@/app/offline-sync/actions";
import { useT } from "@/components/i18n-provider";

export const QUEUE_KEY = "bt-queue";

function readQueue(): OfflineEntry[] {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]"); } catch { return []; }
}

/** Sends entries that were typed offline once the phone is back online. */
export function SyncOfflineQueue() {
  const router = useRouter();
  const tr = useT();
  const busy = useRef(false);
  const [message, setMessage] = useState("");

  const flush = useCallback(async () => {
    if (busy.current || !navigator.onLine) return;
    let queue = readQueue();
    if (!queue.length) return;
    busy.current = true;
    let sent = 0, dropped = 0;
    for (const entry of queue) {
      const res = await syncOfflineEntry(entry);
      if (res.ok) sent++;
      else if (res.permanent) dropped++;
      else break; // try again later, keep order
      queue = readQueue().filter((q) => q.client_id !== entry.client_id);
      localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    }
    busy.current = false;
    if (sent || dropped) {
      setMessage(`${tr(sent === 1 ? "{n} offline entry saved" : "{n} offline entries saved", { n: sent })}${dropped ? `, ${tr("{n} could not be saved", { n: dropped })}` : ""}.`);
      router.refresh();
      setTimeout(() => setMessage(""), 6000);
    }
  }, [router, tr]);

  useEffect(() => {
    const first = setTimeout(() => void flush(), 0);
    window.addEventListener("online", flush);
    return () => { clearTimeout(first); window.removeEventListener("online", flush); };
  }, [flush]);

  if (!message) return null;
  return <p role="status" className="fixed inset-x-4 bottom-24 z-30 mx-auto max-w-sm rounded-md bg-green-700 p-3 text-center text-sm text-white shadow md:bottom-6">{message}</p>;
}
