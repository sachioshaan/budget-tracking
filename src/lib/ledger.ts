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

export type AccountGroups = {
  standalone: { id: string; label: string }[];
  groups: { label: string; options: { id: string; label: string }[] }[];
  parents: { id: string; name: string }[];
};

/**
 * Data for grouped account pickers: a top-level account with pockets becomes a
 * group (its own "Main" entry plus each pocket); one without pockets is listed on its own.
 */
export function accountGroups(accounts: Acc[]): AccountGroups {
  const labels = accountLabelMap(accounts);
  const tops = accounts.filter((a) => !a.parent_id).sort((a, b) => a.name.localeCompare(b.name));
  const standalone: AccountGroups["standalone"] = [];
  const groups: AccountGroups["groups"] = [];
  for (const top of tops) {
    const kids = accounts.filter((a) => a.parent_id === top.id).sort((a, b) => a.name.localeCompare(b.name));
    if (!kids.length) {
      standalone.push({ id: top.id, label: top.name });
      continue;
    }
    groups.push({
      label: top.name,
      options: [top, ...kids].map((a) => ({ id: a.id, label: labels.get(a.id) ?? a.name })),
    });
  }
  return { standalone, groups, parents: tops.map((t) => ({ id: t.id, name: t.name })) };
}
