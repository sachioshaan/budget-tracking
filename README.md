# Budget Tracker

Household budgeting and spending tracker (PWA). Next.js + Supabase, deployed on Vercel.

## Local development

```bash
cp .env.example .env.local   # fill in your Supabase URL and publishable key
npm install
npm run dev
```

## Database

SQL lives in `supabase/migrations/`. Apply each file in order in the Supabase
dashboard: **SQL Editor → New query → paste → Run**.

Money is stored as signed integers in hundredths of the currency
(IDR 25.000 → `2500000`). Negative means money out.

## Design rules

- **No shadow expenses.** Moves between your own accounts and pockets, and credit
  card payments, are transfers (two linked rows, opposite signs). They never count
  as income or spending. Fees and tax are separate expense rows.
- A pocket is an account with `parent_id` set and holds its own balance. Net worth sums every account and pocket once.

## Setup checklist

1. Supabase: run each file in `supabase/migrations/` in order in the SQL Editor (0001, then 0002, ...).
2. Supabase → Authentication → URL Configuration: set Site URL to the Vercel URL
   and add redirect URLs (`<vercel-url>/**`, `https://*-<vercel-team>.vercel.app/**`,
   `http://localhost:3000/**`).
3. Vercel env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (Production and Preview).
4. Never expose the Supabase secret/service_role key in the app or in git.

## Statement parsers

`src/lib/import/` reads bank statement PDFs (BCA Tahapan, BCA credit card, Krom).
Parsing runs on text positions extracted by pdf.js, never on images. Every parsed
section is reconciled against the statement's own opening and closing balance,
totals and printed running balances; a statement that does not reconcile must not be imported.

```bash
npm test   # builds synthetic PDFs (invented data) and parses them
```

Real statements contain personal data. Never commit them; the tests only use generated PDFs.
