import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { accountLabelMap } from "@/lib/ledger";
import { applyFilters, resolveFilters, tagJoin } from "../filters";
import { fetchAll } from "@/lib/fetch-all";

// Cells starting with = + - @ can run as formulas in spreadsheets; prefix text cells with a quote.
function cell(value: string | null | undefined, isText = true) {
  let s = value ?? "";
  if (isText && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: household } = await supabase
    .from("households").select("month_start_day").limit(1).single();
  if (!household) return new Response("No household", { status: 404 });

  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  const f = resolveFilters(sp, household.month_start_day);

  const select =
    "occurred_on,amount,kind,merchant,notes,account_id,category:categories(name),transaction_tags(tags(name))" + tagJoin(f);
  let data: unknown[];
  try {
    data = await fetchAll<unknown>((a, b) =>
      applyFilters(supabase.from("transactions").select(select), f)
        .order("occurred_on", { ascending: false }).order("id").range(a, b));
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Export failed", { status: 500 });
  }

  type R = {
    occurred_on: string; amount: number; kind: string; merchant: string | null; notes: string | null;
    account_id: string; category: { name: string } | null;
    transaction_tags: { tags: { name: string } | null }[];
  };
  const { data: accs } = await supabase.from("accounts").select("id,name,parent_id");
  const accountName = accountLabelMap(accs ?? []);
  const lines = ["date,account,type,category,merchant,notes,tags,amount"];
  for (const r of data as R[]) {
    lines.push([
      cell(r.occurred_on, false), cell(accountName.get(r.account_id)), cell(r.kind, false), cell(r.category?.name),
      cell(r.merchant), cell(r.notes),
      cell(r.transaction_tags.map((t) => t.tags?.name).filter(Boolean).join(" ")),
      cell((Number(r.amount) / 100).toFixed(2), false),
    ].join(","));
  }
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="transactions.csv"',
    },
  });
}
