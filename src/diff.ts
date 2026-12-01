import path from "node:path";
import { loadLocales } from "./ledger.js";

export type DiffStatus = "same" | "different" | "missing-a" | "missing-b" | "missing-both";

export interface DiffEntry {
  key: string;
  a: string | undefined;
  b: string | undefined;
  status: DiffStatus;
  /** true when locale A's value equals the source locale's value (i.e. untranslated) */
  untranslatedA: boolean;
  untranslatedB: boolean;
}

export interface LocaleDiff {
  root: string;
  a: string;
  b: string;
  sourceLocale?: string;
  entries: DiffEntry[];
  summary: {
    total: number;
    same: number;
    different: number;
    missingA: number;
    missingB: number;
    missingBoth: number;
    untranslated: number;
  };
}

export interface DiffOptions {
  localesDir?: string;
  sourceLocale?: string; // optional; enables untranslated detection
}

export async function diffLocales(
  root: string,
  localeA: string,
  localeB: string,
  options: DiffOptions = {}
): Promise<LocaleDiff> {
  const absRoot = path.resolve(root);
  const locales = await loadLocales(absRoot, options.localesDir ?? "locales");
  const byLocale = new Map(locales.map((l) => [l.locale, l.values]));
  const aVals = byLocale.get(localeA);
  const bVals = byLocale.get(localeB);
  if (!aVals) throw new Error(`Locale "${localeA}" not found`);
  if (!bVals) throw new Error(`Locale "${localeB}" not found`);

  const sourceLocale = options.sourceLocale;
  const sourceVals = sourceLocale ? byLocale.get(sourceLocale) : undefined;

  const keys = new Set<string>([...Object.keys(aVals), ...Object.keys(bVals)]);
  const entries: DiffEntry[] = [];
  for (const key of [...keys].sort()) {
    const a = aVals[key];
    const b = bVals[key];
    const aMissing = a === undefined || a === "";
    const bMissing = b === undefined || b === "";
    let status: DiffStatus;
    if (aMissing && bMissing) status = "missing-both";
    else if (aMissing) status = "missing-a";
    else if (bMissing) status = "missing-b";
    else status = a === b ? "same" : "different";

    let untranslatedA = false;
    let untranslatedB = false;
    if (sourceVals) {
      const src = sourceVals[key];
      if (src !== undefined && src !== "") {
        if (!aMissing && a === src) untranslatedA = true;
        if (!bMissing && b === src) untranslatedB = true;
      }
    }

    entries.push({ key, a: aMissing ? undefined : a, b: bMissing ? undefined : b, status, untranslatedA, untranslatedB });
  }

  const summary = {
    total: entries.length,
    same: entries.filter((e) => e.status === "same").length,
    different: entries.filter((e) => e.status === "different").length,
    missingA: entries.filter((e) => e.status === "missing-a" || e.status === "missing-both").length,
    missingB: entries.filter((e) => e.status === "missing-b" || e.status === "missing-both").length,
    missingBoth: entries.filter((e) => e.status === "missing-both").length,
    untranslated: entries.filter((e) => e.untranslatedA || e.untranslatedB).length,
  };

  return { root: absRoot, a: localeA, b: localeB, sourceLocale, entries, summary };
}
