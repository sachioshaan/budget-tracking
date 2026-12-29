// Auto-categorization rules: a rule matches when its pattern appears in the text.

export type CategoryRule = { id: string; pattern: string; category_id: string; priority: number; active: boolean };
export type CategoryRef = { id: string; kind: string };

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * First matching rule's category. Higher priority wins, then the longer (more specific) pattern.
 * A rule is ignored when its category is for the other kind (an income category on an expense).
 */
export function categoryFor(
  rules: CategoryRule[], categories: CategoryRef[], text: string, kind: "income" | "expense",
): string | null {
  const haystack = norm(text);
  const kindOf = new Map(categories.map((c) => [c.id, c.kind]));
  const ordered = rules
    .filter((r) => r.active && kindOf.get(r.category_id) === kind)
    .sort((a, b) => b.priority - a.priority || b.pattern.length - a.pattern.length);
  return ordered.find((r) => haystack.includes(norm(r.pattern)))?.category_id ?? null;
}
