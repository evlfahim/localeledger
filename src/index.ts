export const VERSION = "0.1.0";

export interface KeyUsage {
  key: string;
  file: string;
  line: number;
  language: string;
}

export interface ScanResult {
  root: string;
  usages: KeyUsage[];
  byKey: Record<string, KeyUsage[]>;
}

export { scanProject, extractUsages } from "./scanner.js";
export type { KeyUsage as ScannerKeyUsage, ScanResult as ScannerScanResult } from "./scanner.js";

export { buildLedger, loadLocales, loadLocaleFile, normalizeKey } from "./ledger.js";
export type { Ledger, LedgerEntry, LedgerOptions, LocaleFile } from "./ledger.js";

export { diffLocales } from "./diff.js";
export type { LocaleDiff, DiffEntry, DiffStatus, DiffOptions } from "./diff.js";

export { copyKey, copyValue, copyJsonSnippet, setLocaleValue } from "./actions.js";
export type { CopySnippetOptions, EditResult } from "./actions.js";

export { proposeEdits, acceptProposal, rejectProposal } from "./propose.js";
export type { Proposal, ProposalAction, ProposalSource, ProposeOptions, AcceptResult } from "./propose.js";
