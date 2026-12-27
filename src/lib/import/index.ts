import { isBca, parseBca } from "./bca.ts";
import { isBcaCard, parseBcaCard } from "./bca-card.ts";
import { isKrom, parseKrom } from "./krom.ts";
import type { Page, ParsedStatement } from "./types.ts";

export type { ParsedStatement, ParsedSection, ParsedRow, Page, Line, Token, RowKind, Check } from "./types.ts";

/** Pick the right parser for a statement. Returns null when the bank is not recognised. */
export function parseStatement(pages: Page[]): ParsedStatement | null {
  if (isBcaCard(pages)) return parseBcaCard(pages);
  if (isKrom(pages)) return parseKrom(pages);
  if (isBca(pages)) return parseBca(pages);
  return null;
}

/** True when every check in the statement passed and nothing was left unread. */
export function isReconciled(s: ParsedStatement): boolean {
  const ok = (c: { ok: boolean; advisory?: boolean }) => c.ok || !!c.advisory;
  return s.warnings.length === 0 && s.checks.every(ok) && s.sections.every((x) => x.checks.every(ok));
}
