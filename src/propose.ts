import path from "node:path";
import { buildLedger, type Ledger, type LedgerEntry } from "./ledger.js";
import { setLocaleValue } from "./actions.js";

export type ProposalAction = "set" | "remove";
export type ProposalSource = "heuristic" | "llm";

export interface Proposal {
  key: string;
  locale: string; // locale the proposal applies to ("" for key-level remove)
  action: ProposalAction;
  value: string; // suggested value (empty for remove)
  reason: string;
  source: ProposalSource;
}

export interface ProposeOptions {
  localesDir?: string;
  sourceLocale?: string;
  /** Optional LLM hook: given a prompt, returns a suggested value (or empty string to skip). */
  llm?: (prompt: string) => Promise<string>;
  /** Only propose for these keys (default: all stale/missing). */
  keys?: string[];
}

function majorityValue(entry: LedgerEntry, sourceLocale: string): string | undefined {
  const counts = new Map<string, number>();
  for (const [loc, v] of Object.entries(entry.values)) {
    if (loc === sourceLocale) continue;
    if (v === undefined || v === "") continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best: string | undefined;
  let bestN = 0;
  for (const [v, n] of counts) {
    if (n > bestN) { best = v; bestN = n; }
  }
  return best;
}

function heuristicProposal(entry: LedgerEntry, locale: string, sourceLocale: string): Proposal | null {
  const src = entry.values[sourceLocale];
  const current = entry.values[locale];
  if (current === undefined || current === "") {
    if (src !== undefined && src !== "") {
      return { key: entry.key, locale, action: "set", value: src, reason: `missing in "${locale}"; source-locale fallback`, source: "heuristic" };
    }
    const majority = majorityValue(entry, sourceLocale);
    if (majority !== undefined) {
      return { key: entry.key, locale, action: "set", value: majority, reason: `missing in "${locale}" and source locale; majority-vote fallback`, source: "heuristic" };
    }
    return null;
  }
  return null;
}

/**
 * Build proposed edits for missing/stale keys.
 * - Missing locale value → suggest source-locale fallback (or majority vote).
 * - Unused key → suggest removal.
 * - Stale key (missing in source) → suggest majority-vote value for source locale.
 */
export async function proposeEdits(root: string, options: ProposeOptions = {}): Promise<Proposal[]> {
  const absRoot = path.resolve(root);
  const ledger: Ledger = await buildLedger(absRoot, {
    localesDir: options.localesDir,
    sourceLocale: options.sourceLocale,
  });
  const sourceLocale = ledger.sourceLocale;
  const keyFilter = options.keys ? new Set(options.keys) : null;
  const proposals: Proposal[] = [];

  for (const entry of ledger.entries) {
    if (keyFilter && !keyFilter.has(entry.key)) continue;

    // Unused key → removal proposal (key-level)
    if (entry.unused) {
      proposals.push({
        key: entry.key,
        locale: "",
        action: "remove",
        value: "",
        reason: "key unused in code",
        source: "heuristic",
      });
      continue;
    }

    // Missing values per locale
    for (const locale of ledger.locales) {
      const current = entry.values[locale];
      if (current !== undefined && current !== "") continue;
      const h = heuristicProposal(entry, locale, sourceLocale);
      if (!h) continue;
      if (options.llm) {
        const prompt = [
          `You are a localization assistant. Suggest a translation for the key "${entry.key}" in locale "${locale}".`,
          `Source locale (${sourceLocale}): ${entry.values[sourceLocale] ?? "(missing)"}`,
          `Existing values: ${JSON.stringify(entry.values)}`,
          `Reply with ONLY the suggested translation, no quotes or explanation.`,
        ].join("\n");
        try {
          const llmValue = (await options.llm(prompt)).trim();
          if (llmValue) {
            proposals.push({ key: entry.key, locale, action: "set", value: llmValue, reason: h.reason, source: "llm" });
            continue;
          }
        } catch {
          // fall through to heuristic
        }
      }
      proposals.push(h);
    }

    // Stale because source locale is missing the key
    const src = entry.values[sourceLocale];
    if (src === undefined || src === "") {
      const majority = majorityValue(entry, sourceLocale);
      if (majority !== undefined) {
        proposals.push({
          key: entry.key,
          locale: sourceLocale,
          action: "set",
          value: majority,
          reason: `source locale missing; majority-vote fallback`,
          source: "heuristic",
        });
      }
    }
  }

  return proposals;
}

export interface AcceptResult {
  proposal: Proposal;
  applied: boolean;
  path?: string;
}

/** Accept a proposal: write the change back to the locale file. */
export async function acceptProposal(
  root: string,
  proposal: Proposal,
  options: { localesDir?: string } = {}
): Promise<AcceptResult> {
  const absRoot = path.resolve(root);
  if (proposal.action === "remove") {
    // Remove the key from every locale file that contains it.
    const ledger = await buildLedger(absRoot, { localesDir: options.localesDir });
    let lastPath: string | undefined;
    for (const locale of ledger.locales) {
      const entry = ledger.entries.find((e) => e.key === proposal.key);
      if (entry && entry.values[locale] !== undefined && entry.values[locale] !== "") {
        const res = await setLocaleValue(absRoot, locale, proposal.key, "", { localesDir: options.localesDir });
        lastPath = res.path;
      }
    }
    return { proposal, applied: true, path: lastPath };
  }
  const res = await setLocaleValue(absRoot, proposal.locale, proposal.key, proposal.value, { localesDir: options.localesDir });
  return { proposal, applied: true, path: res.path };
}

/** Reject a proposal: no file change, returns the proposal unchanged. */
export function rejectProposal(proposal: Proposal): Proposal {
  return proposal;
}
