"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseAmount } from "@/lib/money";
import { ACCOUNT_TYPES, type AccountType } from "@/app/accounts/presets";
import { validatePayload, type NewAccount, type WizardPayload } from "@/lib/import/commit";

export type CommitResult =
  | { ok: true; summary: Record<string, number | string> }
  | { ok: false; error: string };

export async function commitImport(payload: WizardPayload): Promise<CommitResult> {
  try {
    const invalid = validatePayload(payload);
    if (invalid) return { ok: false, error: invalid };

    const supabase = await createClient();
    const { data: user } = await supabase.auth.getUser();
    const { data: hh } = await supabase.from("households").select("id").limit(1).single();
    if (!user.user || !hh) return { ok: false, error: "Not signed in or no household" };
    const hid = hh.id as string;

    // Only sections with at least one row to import take part.
    const sections = payload.sections
      .map((s) => ({ ...s, rows: s.rows.filter((r) => r.include) }))
      .filter((s) => s.rows.length > 0);
    if (sections.length === 0) return { ok: false, error: "No rows selected" };

    // Categories must match the row type.
    const catIds = [...new Set(sections.flatMap((s) => s.rows.map((r) => r.categoryId)).filter(Boolean))] as string[];
    const catKind = new Map<string, string>();
    if (catIds.length) {
      const { data } = await supabase.from("categories").select("id,kind").in("id", catIds);
      for (const c of data ?? []) catKind.set(c.id, c.kind);
    }
    for (const s of sections) for (const r of s.rows) {
      if (r.categoryId && (r.kind === "transfer" || catKind.get(r.categoryId) !== r.kind)) {
        return { ok: false, error: `Category does not match the type of "${r.raw.slice(0, 40)}"` };
      }
    }

    // Create accounts the user asked for on the spot.
    const accountIds: string[] = [];
    for (const s of sections) {
      if ("id" in s.account) { accountIds.push(s.account.id); continue; }
      const id = await createAccount(supabase, hid, user.user.id, s.account.new);
      if (typeof id !== "string") return { ok: false, error: id.error };
      accountIds.push(id);
    }

    // Both sides of a pair name each other's account as the counterpart.
    const pairAccounts = new Map<string, Set<string>>();
    sections.forEach((s, i) => s.rows.forEach((r) => {
      if (r.kind === "transfer" && r.pairKey) {
        const set = pairAccounts.get(r.pairKey) ?? new Set<string>();
        set.add(accountIds[i]);
        pairAccounts.set(r.pairKey, set);
      }
    }));

    const rpc = {
      household_id: hid,
      file_name: payload.fileName.slice(0, 200),
      bank: payload.bank,
      period: payload.period,
      sections: sections.map((s, i) => ({
        account_id: accountIds[i],
        account_ref: s.accountRef ?? null,
        rows: s.rows.map((r) => {
          const partnerAccount = r.pairKey
            ? [...(pairAccounts.get(r.pairKey) ?? [])].find((a) => a !== accountIds[i])
            : undefined;
          return {
            key: r.key, date: r.date, amount: r.amount, raw: r.raw, merchant: r.merchant.trim().slice(0, 120),
            kind: r.kind, category_id: r.kind === "transfer" ? null : r.categoryId, external_id: r.externalId ?? null,
            pair_key: r.kind === "transfer" ? r.pairKey ?? null : null,
            counterpart_account_id: r.kind === "transfer" ? partnerAccount ?? r.counterpartAccountId ?? null : null,
          };
        }),
      })),
    };

    const { data, error } = await supabase.rpc("import_commit", { p: rpc });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/", "layout");
    return { ok: true, summary: data as Record<string, number | string> };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Import failed" };
  }
}

async function createAccount(
  supabase: Awaited<ReturnType<typeof createClient>>, hid: string, uid: string, spec: NewAccount,
): Promise<string | { error: string }> {
  const name = spec.name.trim();
  if (!name) return { error: "Name the new account" };
  if (!ACCOUNT_TYPES.includes(spec.type as AccountType)) return { error: "Invalid type for the new account" };
  const opening = parseAmount(spec.opening || "0");
  if (opening === null) return { error: "Invalid opening balance for the new account" };
  if (spec.parentId) {
    const { data } = await supabase.from("accounts").select("id").eq("id", spec.parentId)
      .eq("household_id", hid).is("parent_id", null).maybeSingle();
    if (!data) return { error: "Parent account not found" };
  }
  const { data, error } = await supabase.from("accounts").insert({
    household_id: hid, owner_id: uid, parent_id: spec.parentId, name, type: spec.type, opening_balance: opening,
  }).select("id").single();
  if (error || !data) return { error: error?.message ?? "Could not create the account" };
  return data.id as string;
}

export async function undoImport(form: FormData) {
  const supabase = await createClient();
  await supabase.from("import_batches").delete().eq("id", String(form.get("id") ?? ""));
  revalidatePath("/", "layout");
}
