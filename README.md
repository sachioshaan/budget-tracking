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

## Importing statements

`/import` reads one or more statement PDFs in the browser (nothing is uploaded), shows every
row for review, and saves them through the `import_commit` database function in one transaction.

- Each section (a BCA pocket, a Krom pocket, a card) is mapped to an account. The statement's
  account number is remembered on the account so the next import maps automatically.
- Both sides of a transfer found in the same upload are linked. A transfer with no match asks for
  the other account; the other side is created (or one of your manual entries is turned into it).
- Re-importing a file adds nothing: every row has a fingerprint. Entries you typed by hand are
  matched (same account, amount, within 3 days) instead of duplicated.
- A section whose rows do not add up to the statement's closing balance is blocked unless you
  explicitly accept the difference.
- Past imports can be undone from the same page.

## Budgets, dashboard, income distribution

- **Budgets** (`/budgets`): one limit per expense category and budget month, three types:
  fixed (same every month), variable (a default you can change for one month), one-time (a total between two dates).
  Spending is counted from expense transactions only; transfers never count. Each budget shows what is left and a
  straight-line forecast from the pace so far.
- **Dashboard** (`/`): income, spending and net for the month, budget progress and the ones heading over, top spending
  categories, the last six months, net worth, and deposits maturing within 60 days.
- **Income distribution** (`/allocations`): rules that move part of an income into pockets (fixed amount, percent, or
  "the amount of a budget"). Preview, then create the transfers in one step. An income can be distributed once.
- Run `supabase/migrations/0004_budgets_allocations.sql` for these.
- Queries that sum many rows page through results (`src/lib/fetch-all.ts`) because Supabase returns at most 1000 rows per request.

## Recurring transactions and savings goals

- **Recurring** (`/recurring`): rent, subscriptions, salary or standing transfers on a weekly, monthly or yearly
  schedule. "Automatic" items are added when anyone opens the app on or after the due date (including missed days);
  others wait on the dashboard for you to add or skip. Each date is created once, even if two devices open the app
  together. Statement imports match these entries instead of duplicating them.
- **Goals** (`/goals`): a target amount and optional date, linked to the account or pocket that holds the money. Progress
  follows its balance; the forecast uses your planned monthly amount, or what actually went in over the last 3 months.
- Run `supabase/migrations/0005_recurring_goals.sql` for these.

## Quick add and category rules

- **Quick add** (dashboard and Transactions): type one line such as `kopi 25rb kemarin`, `gaji 8jt`, `lunch 45.000 bca #work`.
  It reads the amount (`25rb`, `1,5jt`, `4.5k`, `Rp25.000`), the day (`kemarin`, `2 hari lalu`, `27/12`, `5 des`), the account
  (any word from its name), tags and income words, then shows the filled-in form to confirm.
- **Category rules** (`/rules`): "when the merchant contains X, use category Y". Used by quick add and by the statement import,
  and applied in one step to transactions that have no category. Create one while editing a transaction by ticking
  "Always use this category for this merchant".
- Run `supabase/migrations/0006_category_rules.sql` for the rules.

## App shell, install and offline

- Navigation: a sidebar on large screens and a bottom bar on phones (Home, Transactions, Add, Budgets, More). The middle
  button jumps to quick add. `/more` lists everything, with Install and Sign out.
- Install: `manifest.ts`, generated icons at `/pwa-icon/*`, and `public/sw.js`. On Android/desktop Chrome use "Install app" on
  the More page; on iPhone use Share, then Add to Home Screen.
- Offline: the service worker keeps only the app's own static files. Pages with your data are never cached. With no
  connection it shows `public/offline.html`, a small form that saves entries on the phone (`bt-queue`); they are sent when
  the app is opened online, once each (`client_id` is unique). The account and category list it offers is refreshed whenever
  the dashboard or Transactions page loads, and removed on the sign-in page.
- Run `supabase/migrations/0007_offline_entries.sql`.

## Alerts

`/alerts` and the dashboard list what needs attention: budgets over their limit, at your warning level (default 80%, set in
Settings) or heading over at the current pace, recurring items due, deposits maturing within 7 days (or overdue), goals behind
schedule. They appear when the app is opened; nothing is sent as a notification. Run `supabase/migrations/0008_alert_threshold.sql`.

## Languages

English and Indonesian. The language follows the browser the first time (Indonesian browsers get Indonesian), then the
EN/ID switch on the More page, sidebar and sign-in page; it is remembered on the device and on the account. All visible text
goes through `tr("English text")` with the Indonesian in `src/lib/i18n/messages-id.ts`; `npm test` checks that nothing is missing.
Names you type (accounts, categories, merchants) are not translated.

## Adding things: separate pages

Lists and "add" forms are separate screens. `/transactions/new` (tabs: Quick add, Income / Expense, Transfer) and
`/accounts/new` (tabs: Account, Pocket) are linked from "+ Add" buttons on their lists and from the Add tab. Forms send
`return_to` (where to go after saving) and `error_to` (where to show a problem, so the chosen tab stays); both are
checked by `safePath()` so they can only point inside the app. The transaction list has tick boxes and a bulk delete.

The same pattern applies to budgets (tabs: Fixed, Variable, One-time), goals (Follow an account, I enter the amount),
recurring (Expense, Income, Transfer), categories (Expense, Income), income-distribution rules (Fixed, Percent, Budget),
and, without tabs, deposits, category rules and tags. Editing stays on the list. After an error on an add page the typed
values are not kept.
