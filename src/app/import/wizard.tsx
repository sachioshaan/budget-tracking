"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import { AccountPicker, NEW } from "@/components/account-picker";
import { Spinner } from "@/components/submit-button";
import { buttonClass, inputClass } from "@/lib/form";
import { formatAmount } from "@/lib/money";
import type { AccountGroups } from "@/lib/ledger";
import { activeSections, validatePayload, type NewAccount, type WizardPayload } from "@/lib/import/commit";
import { readStatementFile } from "@/lib/import/browser";
import { pairTransfers } from "@/lib/import/pair";
import { categoryFor, type CategoryRule } from "@/lib/categorize";
import type { ParsedStatement } from "@/lib/import/types";
import type { CommitResult } from "./actions";
import { useT } from "@/components/i18n-provider";

type Kind = "income" | "expense" | "transfer";
type Account = { id: string; name: string; type: string; externalRef: string | null };
type Category = { id: string; name: string; kind: string };
type FileEntry = { id: string; name: string; status: "parsing" | "ok" | "error"; error?: string; statement?: ParsedStatement };
type SecState = { account: string; spec: NewAccount; override: boolean };
type RowState = { include: boolean; kind: Kind; categoryId: string; merchant: string; date: string; counterpart: string };

const emptySpec: NewAccount = { name: "", type: "checking", parentId: null, opening: "" };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function ImportWizard({
  groups, accounts, categories, rules, commit,
}: {
  groups: AccountGroups; accounts: Account[]; categories: Category[]; rules: CategoryRule[];
  commit: (p: WizardPayload) => Promise<CommitResult>;
}) {
  const tr = useT();
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [sec, setSec] = useState<Record<string, SecState>>({});
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [result, setResult] = useState<CommitResult | null>(null);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [pending, start] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);

  // A card payment most likely goes to your only credit card; a deposit move to your only deposit account.
  const suggestCounterpart = (description: string) => {
    const only = (type: string) => { const m = accounts.filter((a) => a.type === type); return m.length === 1 ? m[0].id : ""; };
    if (/KARTU KREDIT/i.test(description)) return only("credit_card");
    if (/DEPOSITO/i.test(description)) return only("deposit");
    return "";
  };

  // ---- reading files -------------------------------------------------------------------------
  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setResult(null);
    for (const file of Array.from(list)) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setFiles((f) => [...f, { id, name: file.name, status: "parsing" }]);
      const res = await readStatementFile(file, (name, wrong) =>
        window.prompt(wrong ? tr("Wrong password for {name}. Try again:", { name }) : tr("Password for {name}:", { name })));
      if ("error" in res) {
        setFiles((f) => f.map((x) => (x.id === id ? { ...x, status: "error", error: res.error } : x)));
        continue;
      }
      const st = res.statement;
      const newSec: Record<string, SecState> = {};
      const newRows: Record<string, RowState> = {};
      st.sections.forEach((s, si) => {
        const key = `${id}:${si}`;
        const byRef = s.accountRef ? accounts.find((a) => a.externalRef === s.accountRef) : undefined;
        const byName = accounts.filter((a) => norm(a.name) === norm(s.label));
        newSec[key] = {
          account: byRef?.id ?? (byName.length === 1 ? byName[0].id : ""),
          spec: { ...emptySpec }, override: false,
        };
        s.rows.forEach((r, ri) => {
          const wanted = r.categoryHint?.toLowerCase();
          const rowKind = r.amount > 0 ? "income" : "expense";
          // Built-in hints (interest, tax, fees) first, then your own rules.
          const byHint = wanted ? categories.find((c) => c.kind === rowKind && c.name.toLowerCase() === wanted) : undefined;
          const cat = byHint ?? (r.kind === "transfer" ? undefined : { id: categoryFor(rules, categories, `${r.merchant} ${r.description}`, rowKind) ?? "" });
          newRows[`${key}:${ri}`] = {
            include: true, kind: r.kind, categoryId: r.kind === "transfer" ? "" : cat?.id ?? "",
            merchant: r.merchant, date: r.date, counterpart: r.kind === "transfer" ? suggestCounterpart(r.description) : "",
          };
        });
      });
      setSec((s) => ({ ...s, ...newSec }));
      setRows((r) => ({ ...r, ...newRows }));
      setFiles((f) => f.map((x) => (x.id === id ? { ...x, status: "ok", statement: st } : x)));
    }
  }

  const sections = useMemo(
    () => files.flatMap((f) => (f.statement ? f.statement.sections.map((s, i) => ({ key: `${f.id}:${i}`, file: f, section: s })) : [])),
    [files],
  );

  // ---- pairing the two sides of transfers ------------------------------------------------------
  const partners = useMemo(() => {
    const inputs = sections.flatMap(({ key, section }) =>
      section.rows.flatMap((r, ri) => {
        const rs = rows[`${key}:${ri}`];
        if (!rs || !rs.include || rs.kind !== "transfer") return [];
        const acc = sec[key]?.account;
        return [{ key: `${key}:${ri}`, section: key, accountId: acc && acc !== NEW ? acc : null, date: rs.date, amount: r.amount, externalId: r.externalId }];
      }));
    return pairTransfers(inputs);
  }, [sections, rows, sec]);

  const labelOfSection = (key: string) => {
    const s = sections.find((x) => x.key === key);
    const chosen = sec[key]?.account;
    if (chosen && chosen !== NEW) return accountLabel(chosen);
    return s?.section.label ?? "";
  };
  const accountLabel = (id: string) => {
    for (const a of groups.standalone) if (a.id === id) return a.label;
    for (const g of groups.groups) for (const o of g.options) if (o.id === id) return o.label;
    return "";
  };
  const sectionOfRow = (rowKey: string) => rowKey.split(":").slice(0, 2).join(":");

  // ---- derived status ------------------------------------------------------------------------
  const status = sections.map(({ key, section, file }) => {
    const failing = [...section.checks, ...(file.statement?.checks ?? [])].filter((c) => !c.ok && !c.advisory);
    const included = section.rows.filter((_, ri) => rows[`${key}:${ri}`]?.include).length;
    return { key, failing, included, needsOverride: failing.length > 0 && !sec[key]?.override };
  });
  const needCounterpart = sections.flatMap(({ key, section }) =>
    section.rows.flatMap((_, ri) => {
      const k = `${key}:${ri}`, rs = rows[k];
      return rs?.include && rs.kind === "transfer" && !partners.has(k) && !rs.counterpart ? [k] : [];
    })).length;
  const unresolved = sections.flatMap(({ key, section }) =>
    section.rows.flatMap((r, ri) => {
      const k = `${key}:${ri}`, rs = rows[k];
      return rs?.include && rs.kind === "transfer" && !partners.has(k) && !rs.counterpart ? [{ k, r, rs, label: section.label }] : [];
    }));
  const [bulk, setBulk] = useState("");
  const attentionRef = useRef<HTMLDivElement>(null);
  const missingAccount = status.some((s) => {
    const st = sec[s.key];
    return s.included > 0 && (!st?.account || (st.account === NEW && !st.spec.name.trim()));
  });
  const totalIncluded = status.reduce((a, s) => a + s.included, 0);
  const blocked = pending || totalIncluded === 0 || missingAccount || needCounterpart > 0 || status.some((s) => s.included > 0 && s.needsOverride);

  // ---- submit --------------------------------------------------------------------------------
  function submit() {
    const first = files.find((f) => f.statement)?.statement;
    const payload: WizardPayload = {
      fileName: files.filter((f) => f.statement).map((f) => f.name).join(", "),
      bank: [...new Set(files.flatMap((f) => (f.statement ? [f.statement.bank] : [])))].join("+"),
      period: first?.period ?? "",
      sections: sections.map(({ key, section }) => {
        const st = sec[key];
        return {
          key, label: section.label, accountRef: section.accountRef,
          account: st.account === NEW ? { new: st.spec } : { id: st.account },
          opening: section.opening, closing: section.closing, override: st.override,
          rows: section.rows.map((r, ri) => {
            const k = `${key}:${ri}`, rs = rows[k];
            const partner = partners.get(k);
            return {
              key: k, include: rs.include, date: rs.date, amount: r.amount, raw: r.description,
              merchant: rs.merchant, kind: rs.kind, categoryId: rs.categoryId || null, externalId: r.externalId,
              pairKey: partner ? [k, partner].sort().join("|") : null,
              counterpartAccountId: rs.counterpart || null,
            };
          }),
        };
      }),
    };
    const invalid = validatePayload({ ...payload, sections: activeSections(payload) });
    if (invalid) { setResult({ ok: false, error: invalid }); return; }
    setResult(null);
    const dates = payload.sections.flatMap((x) => x.rows.filter((r) => r.include).map((r) => r.date)).sort();
    setRange(dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null);
    start(async () => {
      let res: CommitResult;
      try {
        res = await commit(payload);
      } catch {
        res = { ok: false, error: "The server did not respond. Check your connection and try again; nothing was imported." };
      }
      setResult(res);
      if (res.ok) { setFiles([]); setSec({}); setRows({}); topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }
    });
  }

  const patchRow = (k: string, p: Partial<RowState>) => setRows((r) => ({ ...r, [k]: { ...r[k], ...p } }));

  // ---- render --------------------------------------------------------------------------------
  return (
    <div className="flex flex-col gap-4" ref={topRef}>
      {result?.ok && (
        <div role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">
          {tr("Imported {added} new, skipped {skipped} already imported, matched {matched} you had entered by hand. Linked {pairs} transfer pair(s).", {
            added: String(result.summary.inserted), skipped: String(result.summary.duplicates),
            matched: String(result.summary.adopted), pairs: String(result.summary.linked_pairs),
          })}
          {Number(result.summary.counterparts_created) > 0 && ` ${tr("Created {n} missing other side(s).", { n: String(result.summary.counterparts_created) })}`}
          {Number(result.summary.converted) > 0 && ` ${tr("Turned {n} of your entries into transfers.", { n: String(result.summary.converted) })}`}{" "}
          <Link href={range ? `/transactions?from=${range.from}&to=${range.to}` : "/transactions?all=1"} className="underline">{tr("View the imported transactions")}</Link>
        </div>
      )}
      {result && !result.ok && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{tr(result.error)}</p>}

      <label className="flex flex-col gap-1 rounded-md border border-dashed border-zinc-400 p-4 text-sm">
        <span className="font-medium">{tr("Choose statement PDFs (BCA, BCA credit card, Krom)")}</span>
        <span className="text-xs text-zinc-500">{tr("Select several at once so transfers between them can be matched. Files are read in your browser and are not uploaded.")}</span>
        <input type="file" accept="application/pdf" multiple onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
      </label>

      {files.map((f) => (
        <p key={f.id} className={`text-sm ${f.status === "error" ? "text-red-700" : "text-zinc-600"}`}>
          {f.name}: {f.status === "parsing" ? "reading…" : f.status === "error" ? f.error : `${f.statement!.sections.length} section(s), ${f.statement!.sections.reduce((a, s) => a + s.rows.length, 0)} rows`}
          {f.status !== "parsing" && <button className="ml-2 text-xs underline" onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))}>{tr("remove")}</button>}
        </p>
      ))}

      {unresolved.length > 0 && (
        <div ref={attentionRef} className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-medium">{tr("{n} transfer(s) need the other account", { n: unresolved.length })}</p>
          <p className="mb-2 text-xs">
            {tr("Money moved between your own accounts must be recorded on both sides so it is not counted as spending. Pick where each one went or came from, or change it to income/expense. Tip: add the other bank's statement to this upload and matching transfers pair up by themselves.")}</p>
          <div className="mb-3 flex flex-wrap items-end gap-2 rounded-md bg-white/60 p-2 dark:bg-black/30">
            <div className="min-w-0 flex-1">
              <AccountPicker options={groups} value={bulk} onChange={setBulk} placeholder={tr("Same account for all…")} label={tr("Same account for all")} />
            </div>
            <button type="button" className={buttonClass} disabled={!bulk}
              onClick={() => setRows((r) => { const n = { ...r }; for (const u of unresolved) n[u.k] = { ...n[u.k], counterpart: bulk }; return n; })}>
              {tr("Apply to all")} {unresolved.length}
            </button>
          </div>
          <ul className="flex flex-col gap-3">
            {unresolved.map(({ k, r, rs, label }) => (
              <li key={k} className="flex flex-col gap-1 border-t border-amber-300 pt-2">
                <div className="flex justify-between gap-2">
                  <span className="text-xs">{rs.date} · {label}</span>
                  <span className={r.amount > 0 ? "text-green-700" : "text-red-700"}>{formatAmount(r.amount)}</span>
                </div>
                <p className="break-words text-xs">{r.description}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <AccountPicker options={groups} value={rs.counterpart} onChange={(v) => patchRow(k, { counterpart: v })} placeholder={tr("Other account…")} label={tr("Other account")} />
                  </div>
                  <button type="button" className="text-xs underline" onClick={() => patchRow(k, { kind: r.amount > 0 ? "income" : "expense", categoryId: "" })}>
                    {tr("Not a transfer: make it")} {r.amount > 0 ? "income" : "expense"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {sections.map(({ key, section, file }, si) => {
        const st = sec[key];
        const s = status[si];
        return (
          <details key={key} open className="rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
            <summary className="cursor-pointer font-medium">
              {section.label} <span className="text-xs font-normal text-zinc-500">{file.statement!.bank.replace("_", " ")} · {file.statement!.period} · {tr("{n} rows", { n: section.rows.length })}</span>
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              <div className="max-w-sm">
                <AccountPicker options={groups} value={st?.account ?? ""} onChange={(v) => setSec((x) => ({ ...x, [key]: { ...x[key], account: v } }))}
                  spec={st?.spec} onSpec={(spec) => setSec((x) => ({ ...x, [key]: { ...x[key], spec } }))}
                  placeholder={tr("Import into account…")} allowNew label={tr("Account for this section")} />
              </div>
              {s.failing.length === 0 ? (
                <p className="text-xs text-green-700">{tr("Matches the statement: opening + rows = closing balance")}{section.closing !== undefined ? ` (${formatAmount(section.closing)})` : ""}.</p>
              ) : (
                <div className="rounded-md bg-red-50 p-2 text-xs text-red-800">
                  <p className="font-medium">{tr("This section does not match the statement, so some rows may be misread:")}</p>
                  <ul className="list-disc pl-4">
                    {s.failing.map((c, i) => <li key={i}>{tr("{name}: statement {expected}, read {actual}", { name: tr(c.name), expected: c.expected !== undefined ? formatAmount(c.expected) : "?", actual: c.actual !== undefined ? formatAmount(c.actual) : "?" })}{c.note ? ` (${c.note})` : ""}</li>)}
                  </ul>
                  <label className="mt-1 flex items-center gap-2">
                    <input type="checkbox" checked={st?.override ?? false} onChange={(e) => setSec((x) => ({ ...x, [key]: { ...x[key], override: e.target.checked } }))} />
                    {tr("Import anyway (balances will not match the statement)")}</label>
                </div>
              )}
              {file.statement!.warnings.length > 0 && (
                <ul className="list-disc pl-4 text-xs text-amber-700">{file.statement!.warnings.slice(0, 5).map((w, i) => <li key={i}>{w}</li>)}</ul>
              )}

              <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
                {section.rows.map((r, ri) => {
                  const k = `${key}:${ri}`, rs = rows[k];
                  if (!rs) return null;
                  const partner = partners.get(k);
                  const cats = categories.filter((c) => c.kind === rs.kind);
                  return (
                    <li key={k} className={`grid gap-1 py-2 text-sm ${rs.include ? "" : "opacity-50"}`}>
                      <div className="flex items-center gap-2">
                        <input type="checkbox" checked={rs.include} onChange={(e) => patchRow(k, { include: e.target.checked })} aria-label={tr("Import this row")} />
                        <input type="date" className={`${inputClass} w-36`} value={rs.date} onChange={(e) => patchRow(k, { date: e.target.value })} />
                        <span className={`ml-auto shrink-0 ${r.amount > 0 ? "text-green-700" : "text-red-700"}`}>{formatAmount(r.amount)}</span>
                      </div>
                      <input className={inputClass} value={rs.merchant} onChange={(e) => patchRow(k, { merchant: e.target.value })} aria-label={tr("Merchant or payee")} />
                      <p className="break-words text-xs text-zinc-500">{r.description}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <select className={inputClass} value={rs.kind} aria-label={tr("Type")}
                          onChange={(e) => patchRow(k, { kind: e.target.value as Kind, categoryId: "" })}>
                          <option value="expense" disabled={r.amount > 0}>{tr("Expense")}</option>
                          <option value="income" disabled={r.amount < 0}>{tr("Income")}</option>
                          <option value="transfer">{tr("Transfer")}</option>
                        </select>
                        {rs.kind !== "transfer" ? (
                          <select className={`${inputClass} min-w-0`} value={rs.categoryId} onChange={(e) => patchRow(k, { categoryId: e.target.value })} aria-label={tr("Category")}>
                            <option value="">{tr("No category")}</option>
                            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        ) : partner ? (
                          <span className="text-xs text-green-700">{tr("↔ other side in this upload: {account}", { account: labelOfSection(sectionOfRow(partner)) })}</span>
                        ) : (
                          <div className="min-w-0 flex-1">
                            <AccountPicker options={groups} value={rs.counterpart} onChange={(v) => patchRow(k, { counterpart: v })} placeholder={tr("Other account (required)…")} label={tr("Other account")} />
                          </div>
                        )}
                        <span className="text-xs text-zinc-500">{tr(r.reason)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </details>
        );
      })}

      {sections.length > 0 && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-zinc-300 bg-white/95 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/95">
          <button className={`${buttonClass} inline-flex items-center gap-2 bg-zinc-900 text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-zinc-900`} disabled={blocked} onClick={submit}>
            {pending ? <><Spinner /> {tr("Importing… please wait")}</> : tr("Import {n} rows", { n: totalIncluded })}
          </button>
          {result && !result.ok && <span role="alert" className="w-full rounded-md bg-red-50 p-2 text-xs text-red-700">{result.error}</span>}
          {needCounterpart > 0 && (
            <button type="button" className="text-xs font-medium underline" onClick={() => attentionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              {tr("Fix {n} transfer(s)", { n: needCounterpart })}
            </button>
          )}
          <span className="text-xs text-zinc-700 dark:text-zinc-300">
            {missingAccount ? "Choose an account for each section. " : ""}
            {status.some((s) => s.included > 0 && s.needsOverride) ? "A section does not match its statement. " : ""}
          </span>
        </div>
      )}
    </div>
  );
}
