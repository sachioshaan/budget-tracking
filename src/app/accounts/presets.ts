export type AccountType =
  | "cash" | "checking" | "savings" | "deposit" | "credit_card" | "ewallet" | "other";

export const ACCOUNT_TYPES: AccountType[] = [
  "checking", "savings", "deposit", "credit_card", "ewallet", "cash", "other",
];

export type PresetAccount = {
  name: string;
  type: AccountType;
  pockets?: string[];
  deposits?: { name: string; principal: number; rate: number; start: string; maturity: string }[];
};

// Starting layout for this household. Balances start at zero and are edited afterwards.
export const PRESET: PresetAccount[] = [
  { name: "BCA Tahapan Xpresi", type: "checking", pockets: ["General Saving", "Other Savings", "BPJS"] },
  { name: "BCA Credit Card", type: "credit_card" },
  {
    name: "Krom Savings",
    type: "savings",
    pockets: ["Tabungan Utama", "Kantong Extra", "Reserved", "Tabungan", "Uang Harian", "Jajan"],
  },
  {
    name: "Krom Deposito",
    type: "deposit",
    deposits: [
      { name: "Max Deposito", principal: 2000000000, rate: 7.5, start: "2026-10-31", maturity: "2027-01-29" },
      { name: "Flex Deposito", principal: 520317700, rate: 7.0, start: "2026-10-31", maturity: "2027-01-29" },
    ],
  },
];
