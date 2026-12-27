const PAGE = 1000; // Supabase returns at most 1000 rows per request by default.

// Row types of dynamic select strings are not inferred by the client, so the caller names them.
type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

/**
 * Reads every row of a query by paging. `page(from, to)` must return the query with a stable
 * order and `.range(from, to)` applied. Totals computed from a truncated list would be wrong
 * without any error, so this keeps going until a short page arrives.
 */
export async function fetchAll<T>(page: (from: number, to: number) => Page, limit = 100_000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < limit; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}
