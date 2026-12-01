import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import * as yaml from "js-yaml";
import { loadLocaleFile, normalizeKey } from "./ledger.js";

export interface CopySnippetOptions {
  locale?: string; // include value for this locale
  pretty?: boolean; // pretty-print JSON (default true)
}

/** Copyable snippet: just the key. */
export function copyKey(key: string): string {
  return normalizeKey(key);
}

/** Copyable snippet: the value for a locale (or source locale fallback). */
export function copyValue(values: Record<string, string | undefined>, locale: string): string {
  const v = values[locale];
  if (v === undefined || v === "") throw new Error(`No value for locale "${locale}"`);
  return v;
}

/** Copyable snippet: JSON object { key, values }. */
export function copyJsonSnippet(
  key: string,
  values: Record<string, string | undefined>,
  options: CopySnippetOptions = {}
): string {
  const nk = normalizeKey(key);
  const obj: Record<string, unknown> = { key: nk };
  if (options.locale) {
    const v = values[options.locale];
    obj[options.locale] = v ?? null;
  } else {
    obj.values = {};
    for (const [loc, v] of Object.entries(values)) {
      if (v !== undefined && v !== "") (obj.values as Record<string, string>)[loc] = v;
    }
  }
  return JSON.stringify(obj, null, options.pretty === false ? 0 : 2);
}

function unflatten(flat: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) {
    const parts = k.split(".");
    let node = out;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (typeof node[p] !== "object" || node[p] === null || Array.isArray(node[p])) node[p] = {};
      node = node[p] as Record<string, unknown>;
    }
    node[parts[parts.length - 1]] = v;
  }
  return out;
}

export interface EditResult {
  locale: string;
  key: string;
  value: string;
  path: string;
}

/**
 * Set a locale value and save back to the locale file.
 * Preserves the file format (JSON or YAML) and nested key structure.
 */
export async function setLocaleValue(
  root: string,
  locale: string,
  key: string,
  value: string,
  options: { localesDir?: string } = {}
): Promise<EditResult> {
  const absRoot = path.resolve(root);
  const localesDir = options.localesDir ?? "locales";
  const dir = path.join(absRoot, localesDir);
  const { readdir } = await import("node:fs/promises");
  const files = await readdir(dir);
  const match = files.find((f) => /\.(json|ya?ml)$/i.test(f) && path.basename(f).replace(/\.(json|ya?ml)$/i, "") === locale);
  if (!match) throw new Error(`Locale file for "${locale}" not found in ${dir}`);
  const filePath = path.join(dir, match);
  const ext = path.extname(filePath).toLowerCase();
  const raw = await readFile(filePath, "utf8");
  const parsed = ext === ".json" ? JSON.parse(raw) : yaml.load(raw);
  const flat = flattenLocal(parsed);
  const nk = normalizeKey(key);
  if (value === "") delete flat[nk];
  else flat[nk] = value;
  // Preserve the original layout: if the file was flat (all top-level keys
  // contain dots, or no nested objects), write back a flat object with the
  // original key order; otherwise write nested.
  const topKeys = Object.keys(parsed ?? {});
  const isFlat = topKeys.length > 0 && topKeys.every((k) => k.includes("."));
  let out: string;
  if (isFlat) {
    const ordered: Record<string, string> = {};
    const seen = new Set<string>();
    for (const k of topKeys) {
      const nk2 = normalizeKey(k);
      if (flat[nk2] !== undefined) { ordered[k] = flat[nk2]; seen.add(nk2); }
    }
    for (const [k, v] of Object.entries(flat)) {
      if (!seen.has(k)) ordered[k] = v;
    }
    out = ext === ".json" ? JSON.stringify(ordered, null, 2) + "\n" : yaml.dump(ordered, { lineWidth: 120 });
  } else {
    const nested = unflatten(flat);
    out = ext === ".json" ? JSON.stringify(nested, null, 2) + "\n" : yaml.dump(nested, { lineWidth: 120 });
  }
  await writeFile(filePath, out, "utf8");
  return { locale, key: nk, value, path: filePath };
}

function flattenLocal(obj: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  if (obj === null || typeof obj !== "object") return out;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      Object.assign(out, flattenLocal(v, key));
    } else if (v !== null && v !== undefined) {
      out[key] = String(v);
    }
  }
  return out;
}

export { loadLocaleFile };
