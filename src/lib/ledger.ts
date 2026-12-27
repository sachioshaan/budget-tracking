type Acc = { id: string; name: string; parent_id: string | null };

/** "BCA › General Saving" style labels for account pickers. */
export function accountLabels(accounts: Acc[]) {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  return accounts
    .map((a) => ({
      id: a.id,
      label: a.parent_id && byId.get(a.parent_id) ? `${byId.get(a.parent_id)!.name} › ${a.name}` : a.name,
    }))
    .sort((x, y) => x.label.localeCompare(y.label));
}
