export type AccountType =
  | "cash" | "checking" | "savings" | "deposit" | "credit_card" | "ewallet" | "other";

export const ACCOUNT_TYPES: AccountType[] = [
  "checking", "savings", "deposit", "credit_card", "ewallet", "cash", "other",
];
