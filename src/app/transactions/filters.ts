import type { SupabaseClient } from "@supabase/supabase-js";
import { parseAmount } from "@/lib/money";
import { budgetPeriod, today } from "@/lib/period";

export type RawParams = Record<string, string | string[] | undefined>;

export type Filters = {
  from?: string; to?: string; account?: string; category?: string;
  kind?: string; tag?: string; q?: string; min?: number; max?: number;
  all: boolean; page: number;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function resolveFilters(sp: RawParams, startDay: number): Filters {
  const all = one(sp.all) === "1";
  let from = DATE.test(one(sp.from)) ? one(sp.from) : undefined;
  let to = DATE.test(one(sp.to)) ? one(sp.to) : undefined;
  if (!all && !from && !to) {
    const p = budgetPeriod(today(), startDay);
    from = p.start;
    to = p.end;
  }
  const uuid = (k: string) => (UUID.test(one(sp[k])) ? one(sp[k]) : undefined);
  const kind = ["income", "expense", "transfer"].includes(one(sp.kind)) ? one(sp.kind) : undefined;
  const min = one(sp.min) ? parseAmount(one(sp.min)) : null;
  const max = one(sp.max) ? parseAmount(one(sp.max)) : null;
  return {
    from: all ? undefined : from,
    to: all ? undefined : to,
    account: uuid("account"), category: uuid("category"), tag: uuid("tag"),
    kind, q: one(sp.q).trim().slice(0, 100) || undefined,
    min: min !== null ? Math.abs(min) : undefined,
    max: max !== null ? Math.abs(max) : undefined,
    all, page: Math.max(1, Number(one(sp.page)) || 1),
  };
}

export async function tagTransactionIds(supabase: SupabaseClient, tagId: string) {
  const { data } = await supabase
    .from("transaction_tags").select("transaction_id").eq("tag_id", tagId).limit(10000);
  return (data ?? []).map((r) => r.transaction_id as string);
}

// The query builder type is deeply generic; this helper only chains filters on it.
/* eslint-disable @typescript-eslint/no-explicit-any */
export function applyFilters<Q extends { [k: string]: any }>(q: Q, f: Filters, tagIds?: string[]): Q {
  let r: any = q;
  if (f.from) r = r.gte("occurred_on", f.from);
  if (f.to) r = r.lte("occurred_on", f.to);
  if (f.account) r = r.eq("account_id", f.account);
  if (f.category) r = r.eq("category_id", f.category);
  if (f.kind) r = r.eq("kind", f.kind);
  if (tagIds) r = r.in("id", tagIds.length ? tagIds : ["00000000-0000-0000-0000-000000000000"]);
  if (f.q) {
    const s = f.q.replace(/[,()*%\\]/g, " ");
    r = r.or(`merchant.ilike.%${s}%,notes.ilike.%${s}%`);
  }
  const { min, max } = f;
  if (min !== undefined && max !== undefined) {
    r = r.or(`and(amount.gte.${min},amount.lte.${max}),and(amount.lte.${-min},amount.gte.${-max})`);
  } else if (min !== undefined) {
    r = r.or(`amount.gte.${min},amount.lte.${-min}`);
  } else if (max !== undefined) {
    r = r.gte("amount", -max).lte("amount", max);
  }
  return r;
}
/* eslint-enable @typescript-eslint/no-explicit-any */
