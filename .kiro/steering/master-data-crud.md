# Master data needs full CRUD

Owner requirement: every master data / dimension table gets default CRUD screens
in the same pull request that introduces it. Do not ship a dimension that can only
be created or only be listed.

Master data in this app: accounts and pockets, deposits, categories, tags, budgets,
savings goals, recurring rules, auto-categorization rules, household settings, members.

For each one provide:
- **List** with the fields that matter (name, type, balance or count where relevant).
- **Create** form.
- **Edit** form for every user-facing field.
- **Delete** with a confirmation step. If the row is referenced by transactions or
  child rows, block the delete with a clear message or archive it instead, so history
  and balances never change silently.
- Errors shown as a banner (redirect with `?error=`), not the generic error page.
- Link from the home navigation.

Follow the existing pattern in `src/app/accounts` and `src/app/categories`
(server actions, `fail()` helper, `<details>` confirm for delete).
