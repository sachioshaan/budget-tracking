import { sum } from "./lines.ts";

export type NewAccount = { name: string; type: string; parentId: string | null; opening: string };

export type WizardRow = {
  key: string;
  include: boolean;
  date: string;
  amount: number;
  raw: string;
  merchant: string;
  kind: "income" | "expense" | "transfer";
  categoryId: string | null;
  externalId?: string;
  pairKey?: string | null;
  counterpartAccountId?: string | null;
};

export type WizardSection = {
  key: string;
  label: string;
  accountRef?: string;
  account: { id: string } | { new: NewAccount };
  opening?: number;
  closing?: number;
  /** User accepted that this section's totals do not match the statement. */
  override: boolean;
  /** Every parsed row, including ones the user left out. */
  rows: WizardRow[];
};

export type WizardPayload = { fileName: string; bank: string; period: string; sections: WizardSection[] };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;
const KINDS = ["income", "expense", "transfer"];
export const MAX_ROWS = 5000;

/** Sections where at least one row is ticked; others (and their account choice) are ignored. */
export function activeSections(p: WizardPayload): WizardSection[] {
  return (p?.sections ?? []).filter((s) => Array.isArray(s.rows) && s.rows.some((r) => r.include));
}

/** Validates what the browser sent. Returns an error message, or null when it is acceptable. */
export function validatePayload(p: WizardPayload): string | null {
  if (!p || !Array.isArray(p.sections)) return "Nothing to import";
  const active = activeSections(p);
  if (active.length === 0) return "No rows are selected to import";
  let total = 0;
  for (const s of active) {
    if (!Array.isArray(s.rows)) return "Malformed section";
    total += s.rows.length;
    if (total > MAX_ROWS) return `Too many rows (limit ${MAX_ROWS})`;
    if ("id" in s.account) {
      if (!UUID.test(s.account.id)) return `Choose an account for "${s.label}"`;
    } else if (!s.account?.new?.name?.trim()) return `Name the new account for "${s.label}"`;

    for (const r of s.rows) {
      if (!Number.isSafeInteger(r.amount) || r.amount === 0) return `Invalid amount in "${s.label}"`;
      if (!DATE.test(r.date) || Number.isNaN(Date.parse(r.date))) return `Invalid date in "${s.label}"`;
      if (!KINDS.includes(r.kind)) return `Invalid type in "${s.label}"`;
      if (r.kind === "income" && r.amount < 0) return `"${r.raw.slice(0, 40)}" is money out but marked income`;
      if (r.kind === "expense" && r.amount > 0) return `"${r.raw.slice(0, 40)}" is money in but marked expense`;
    }
    if (s.opening !== undefined && s.closing !== undefined && !s.override) {
      const got = s.opening + sum(s.rows.map((r) => r.amount));
      if (got !== s.closing) return `"${s.label}" does not match its statement (expected ${s.closing / 100}, got ${got / 100}). Fix it or accept the difference.`;
    }
    for (const r of s.rows.filter((x) => x.include && x.kind === "transfer")) {
      if (!r.pairKey && !r.counterpartAccountId) return `Choose the other account for the transfer "${r.raw.slice(0, 40)}"`;
    }
  }
  return null;
}
