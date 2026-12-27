// Everything here is plain data so it can be produced in the browser and sent to the server.

export type Token = { str: string; x: number; right: number; y: number };
export type Line = { y: number; tokens: Token[]; text: string };
export type Page = { number: number; width: number; lines: Line[] };

export type Bank = "bca" | "bca_card" | "krom";

/** What the parser believes a row is. The user can change it in the review screen. */
export type RowKind = "income" | "expense" | "transfer";

export type ParsedRow = {
  /** Date the money moved (ISO). For BCA this is the original transaction date when the statement gives one. */
  date: string;
  /** Date the bank booked it (ISO). */
  postedDate: string;
  description: string;
  merchant: string;
  /** Signed, hundredths of IDR. Negative = money out (or a card purchase). */
  amount: number;
  /** Bank reference, when the statement has one (Krom). */
  externalId?: string;
  /** Running balance printed on the statement after this row, when present. */
  balanceAfter?: number;
  kind: RowKind;
  /** Why the parser chose `kind` or flagged a transfer. */
  reason: string;
  /** Suggested category name from built-in rules (fees, tax, interest, cashback). */
  categoryHint?: string;
  /** Card installment info, e.g. "TRAVELOKA-140" 2 of 3. */
  installment?: { n: number; of: number };
};

/** `advisory` checks are shown but do not block an import (e.g. row counts). */
export type Check = { name: string; ok: boolean; expected?: number; actual?: number; note?: string; advisory?: boolean };

export type ParsedSection = {
  /** Account or pocket name as printed (e.g. "GENERAL SAVING", "Uang Harian", "BCA BLIBLI TIKET"). */
  label: string;
  /** Account/card number as printed, when available. */
  accountRef?: string;
  opening?: number;
  closing?: number;
  rows: ParsedRow[];
  checks: Check[];
};

export type ParsedStatement = {
  bank: Bank;
  /** e.g. "November 2026" */
  period: string;
  owner?: string;
  /** Number identifying the whole statement (BCA main account, card customer number). */
  accountRef?: string;
  sections: ParsedSection[];
  /** Checks that span the whole statement (e.g. the card bill total). */
  checks: Check[];
  warnings: string[];
};
