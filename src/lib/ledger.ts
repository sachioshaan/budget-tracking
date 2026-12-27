type Acc = { id: string; name: string; parent_id: string | null };

/**
 * Picker labels that show where an account sits:
 *   pocket                       -> "BCA - General Saving"
 *   parent that has pockets      -> "BCA - Main"
 *   account without pockets      -> "Krom Deposito"
 */
export function accountLabels(accounts: Acc[]) {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const parents = new Set(accounts.map((a) => a.parent_id).filter(Boolean));
  const labelOf = (a: Acc) => {
    const parent = a.parent_id ? byId.get(a.parent_id) : undefined;
    if (parent) return `${parent.name} - ${a.name}`;
    return parents.has(a.id) ? `${a.name} - Main` : a.name;
  };
  return accounts
    .map((a) => ({ id: a.id, label: labelOf(a) }))
    .sort((x, y) => x.label.localeCompare(y.label));
}

/** id -> label lookup for displaying an account next to a transaction. */
export function accountLabelMap(accounts: Acc[]) {
  return new Map(accountLabels(accounts).map((a) => [a.id, a.label]));
}
