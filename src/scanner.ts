import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export interface KeyUsage {
  key: string;
  file: string; // absolute or root-relative path
  line: number;
  language: string;
}

export interface ScanResult {
  root: string;
  usages: KeyUsage[];
  /** key -> usages */
  byKey: Record<string, KeyUsage[]>;
}

const LANGUAGE_BY_EXT: Record<string, string> = {
  ".ts": "typescript",
  ".tsx": "typescript",
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".py": "python",
  ".rb": "ruby",
  ".swift": "swift",
};

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "out", ".next", "coverage"]);

// Matches t("key"), t('key'), t(`key`), i18n.t("key"), i18n.t('key'), $t("key"), $tc("key", ...)
const CALL_RE = /(?:\$|i18n\.|\b(?:t|tc|tct))\s*\(\s*(["'`])([A-Za-z0-9_.\-:/]+)\1/g;

export function extractUsages(content: string, file: string, language: string): KeyUsage[] {
  const usages: KeyUsage[] = [];
  const lineStarts: number[] = [0];
  for (let i = 0; i < content.length; i++) {
    if (content.charCodeAt(i) === 10) lineStarts.push(i + 1);
  }
  const lineOf = (idx: number) => {
    let lo = 0, hi = lineStarts.length - 1, ans = 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lineStarts[mid] <= idx) { ans = mid + 1; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  };
  CALL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CALL_RE.exec(content)) !== null) {
    const key = m[2];
    if (!key) continue;
    usages.push({ key, file, line: lineOf(m.index), language });
  }
  return usages;
}

async function walk(dir: string, out: string[]): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
      await walk(p, out);
    } else if (e.isFile()) {
      const ext = path.extname(e.name).toLowerCase();
      if (LANGUAGE_BY_EXT[ext]) out.push(p);
    }
  }
}

export async function scanProject(root: string): Promise<ScanResult> {
  const absRoot = path.resolve(root);
  const files: string[] = [];
  await walk(absRoot, files);
  const usages: KeyUsage[] = [];
  for (const file of files.sort()) {
    const ext = path.extname(file).toLowerCase();
    const language = LANGUAGE_BY_EXT[ext];
    const content = await readFile(file, "utf8");
    const rel = path.relative(absRoot, file);
    for (const u of extractUsages(content, rel, language)) usages.push(u);
  }
  const byKey: Record<string, KeyUsage[]> = {};
  for (const u of usages) {
    (byKey[u.key] ??= []).push(u);
  }
  return { root: absRoot, usages, byKey };
}
