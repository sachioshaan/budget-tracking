import type { SupabaseClient } from "@supabase/supabase-js";
import { accountGroups, accountLabels, type AccountGroups } from "./ledger.ts";
import type { CategoryRule } from "./categorize.ts";

export type QuickAddData = {
  groups: AccountGroups;
  accounts: { id: string; label: string }[];
  categories: { id: string; name: string; kind: string }[];
  rules: CategoryRule[];
  defaultAccountId: string;
};

export async function loadQuickAddData(supabase: SupabaseClient): Promise<QuickAddData> {
  const [{ data: accs }, { data: cats }, { data: rules }, { data: last }] = await Promise.all([
    supabase.from("accounts").select("id,name,parent_id").eq("archived", false),
    supabase.from("categories").select("id,name,kind").eq("archived", false).order("name"),
    supabase.from("category_rules").select("id,pattern,category_id,priority,active"),
    supabase.from("transactions").select("account_id").neq("kind", "transfer").order("created_at", { ascending: false }).limit(1),
  ]);
  const list = accs ?? [];
  const ids = new Set(list.map((a) => a.id));
  const lastId = last?.[0]?.account_id as string | undefined;
  return {
    groups: accountGroups(list),
    accounts: accountLabels(list),
    categories: cats ?? [],
    rules: (rules ?? []) as CategoryRule[],
    defaultAccountId: lastId && ids.has(lastId) ? lastId : "",
  };
}
