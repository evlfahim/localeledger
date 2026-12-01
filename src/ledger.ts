import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import * as yaml from "js-yaml";
import { scanProject, type ScanResult, type KeyUsage } from "./scanner.js";

export interface LocaleFile {
  locale: string;
  path: string;
  values: Record<string, string>;
}

export interface LedgerEntry {
  key: string;
  values: Record<string, string | undefined>;
  usages: KeyUsage[];
  missingLocales: string[];
  unused: boolean;
  stale: boolean;
  sourceLocale: string;
}

export interface Ledger {
  root: string;
  sourceLocale: string;
  locales: string[];
  entries: LedgerEntry[];
  /** keys present in any locale file */
  allKeys: string[];
  /** keys used in code */
  usedKeys: string[];
}

export interface LedgerOptions {
  localesDir?: string; // default "locales"
  sourceLocale?: string; // default "en"
  scan?: ScanResult; // reuse a prior scan
}

function flatten(obj: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  if (obj === null || typeof obj !== "object") return out;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      Object.assign(out, flatten(v, key));
    } else if (v !== null && v !== undefined) {
      out[key] = String(v);
    }
  }
  return out;
}

export function normalizeKey(key: string): string {
  return key.trim().replace(/\s+/g, " ");
}

export async function loadLocaleFile(filePath: string, locale: string): Promise<LocaleFile> {
  const raw = await readFile(filePath, "utf8");
  const ext = path.extname(filePath).toLowerCase();
  const parsed = ext === ".json" ? JSON.parse(raw) : yaml.load(raw);
  const flat = flatten(parsed);
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries(flat)) {
    const nk = normalizeKey(k);
    if (nk) values[nk] = v;
  }
  return { locale, path: filePath, values };
}

export async function loadLocales(root: string, localesDir = "locales"): Promise<LocaleFile[]> {
  const dir = path.join(root, localesDir);
  const entries = await readdir(dir, { withFileTypes: true });
  const files = entries
    .filter((e) => e.isFile() && /\.(json|ya?ml)$/i.test(e.name))
    .map((e) => e.name)
    .sort();
  const out: LocaleFile[] = [];
  for (const f of files) {
    const locale = path.basename(f).replace(/\.(json|ya?ml)$/i, "");
    out.push(await loadLocaleFile(path.join(dir, f), locale));
  }
  return out;
}

export async function buildLedger(root: string, options: LedgerOptions = {}): Promise<Ledger> {
  const absRoot = path.resolve(root);
  const sourceLocale = options.sourceLocale ?? "en";
  const locales = await loadLocales(absRoot, options.localesDir ?? "locales");
  const scan = options.scan ?? (await scanProject(absRoot));

  const localeNames = locales.map((l) => l.locale);
  const byLocale = new Map(locales.map((l) => [l.locale, l.values]));

  const allKeys = new Set<string>();
  for (const l of locales) for (const k of Object.keys(l.values)) allKeys.add(k);
  for (const k of Object.keys(scan.byKey)) allKeys.add(k);

  const entries: LedgerEntry[] = [];
  for (const key of [...allKeys].sort()) {
    const values: Record<string, string | undefined> = {};
    const missingLocales: string[] = [];
    for (const l of locales) {
      const v = byLocale.get(l.locale)?.[key];
      values[l.locale] = v;
      if (v === undefined || v === "") missingLocales.push(l.locale);
    }
    const usages = scan.byKey[key] ?? [];
    const unused = usages.length === 0;
    const sourceMissing = values[sourceLocale] === undefined || values[sourceLocale] === "";
    const stale = unused || sourceMissing;
    entries.push({ key, values, usages, missingLocales, unused, stale, sourceLocale });
  }

  return {
    root: absRoot,
    sourceLocale,
    locales: localeNames,
    entries,
    allKeys: entries.map((e) => e.key),
    usedKeys: entries.filter((e) => e.usages.length > 0).map((e) => e.key),
  };
}
