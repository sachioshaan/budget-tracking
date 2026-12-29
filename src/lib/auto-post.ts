import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Creates the entries of automatic recurring rules that are due. Idempotent and safe if two devices
 * open the app at once. It runs when a page loads, so a failure here must never break the page.
 */
export async function postDueRecurring(supabase: SupabaseClient, householdId: string, today: string): Promise<number> {
  try {
    const { data, error } = await supabase.rpc("post_due_recurring", { p_household: householdId, p_upto: today });
    return error ? 0 : (data as number) ?? 0;
  } catch {
    return 0;
  }
}
