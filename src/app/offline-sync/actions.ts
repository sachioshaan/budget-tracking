"use server";

import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";

export type OfflineEntry = {
  client_id: string; kind: "income" | "expense"; amount: string; date: string;
  account_id: string; category_id: string | null; merchant: string; created_at: number;
};
export type SyncResult = { ok: true } | { ok: false; error: string; permanent: boolean };

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Saves one entry that was typed offline. Repeating the same client_id is a no-op. */
export async function syncOfflineEntry(e: OfflineEntry): Promise<SyncResult> {
  const bad = (error: string): SyncResult => ({ ok: false, error, permanent: true });
  if (!e || !UUID.test(e.client_id) || !UUID.test(e.account_id)) return bad("Invalid entry");
  if (e.kind !== "income" && e.kind !== "expense") return bad("Invalid type");
  if (!DATE.test(e.date) || Number.isNaN(Date.parse(e.date))) return bad("Invalid date");
  const amount = parseAmount(String(e.amount));
  if (amount === null || amount <= 0) return bad("Invalid amount");

  try {
    const supabase = await createClient();
    const { data: user } = await supabase.auth.getUser();
    const { data: hh } = await supabase.from("households").select("id").limit(1).maybeSingle();
    if (!user.user || !hh) return { ok: false, error: "Not signed in", permanent: false };

    if (e.category_id) {
      const { data: cat } = await supabase.from("categories").select("kind").eq("id", e.category_id).maybeSingle();
      if (!cat || cat.kind !== e.kind) e = { ...e, category_id: null }; // category was removed or changed type
    }
    const { error } = await supabase.from("transactions").insert({
      household_id: hh.id, account_id: e.account_id, occurred_on: e.date, kind: e.kind,
      amount: e.kind === "expense" ? -amount : amount, category_id: e.category_id || null,
      merchant: String(e.merchant ?? "").slice(0, 120) || null, notes: "Added offline", client_id: e.client_id, created_by: user.user.id,
    });
    if (error) {
      if (error.code === "23505") return { ok: true }; // already synced
      if (error.code === "23503" || error.code === "42501") return bad("The account no longer exists or is not available to you");
      return { ok: false, error: error.message, permanent: false };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not reach the server", permanent: false };
  }
}
