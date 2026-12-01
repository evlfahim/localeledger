import { describe, it, expect } from "vitest";
import { extractUsages, scanProject } from "../src/scanner.js";
import path from "node:path";

describe("extractUsages", () => {
  it("extracts t() calls with line numbers across languages", () => {
    const content = `import { t } from "./i18n";
const a = t("greeting.hello");
const b = i18n.t('nav.home');
`;
    const usages = extractUsages(content, "app.ts", "typescript");
    expect(usages).toHaveLength(2);
    expect(usages[0]).toMatchObject({ key: "greeting.hello", line: 2, language: "typescript" });
    expect(usages[1]).toMatchObject({ key: "nav.home", line: 3 });
  });

  it("handles python/ruby/swift syntax", () => {
    const py = `from i18n import t\ndef f():\n    return t("errors.network")\n`;
    expect(extractUsages(py, "a.py", "python")[0]).toMatchObject({ key: "errors.network", line: 3 });
    const rb = `t("errors.notFound")\n`;
    expect(extractUsages(rb, "a.rb", "ruby")[0]).toMatchObject({ key: "errors.notFound", line: 1 });
    const sw = `return t("greeting.farewell")\n`;
    expect(extractUsages(sw, "a.swift", "swift")[0]).toMatchObject({ key: "greeting.farewell", line: 1 });
  });

  it("ignores non-key calls and template placeholders", () => {
    const content = `const x = foo("not-a-key");\nconst y = t(\`greeting.\${name}\`);\n`;
    const usages = extractUsages(content, "a.ts", "typescript");
    expect(usages).toHaveLength(0);
  });
});

describe("scanProject", () => {
  it("scans the sample fixture and builds a key -> usages map", async () => {
    const root = path.resolve(__dirname, "../fixtures/sample-app");
    const result = await scanProject(root);
    expect(result.usages.length).toBeGreaterThanOrEqual(5);
    expect(result.byKey["greeting.hello"][0]).toMatchObject({ file: "src/app.ts", line: 4 });
    expect(result.byKey["errors.network"][0].language).toBe("python");
    expect(result.byKey["errors.notFound"][0].language).toBe("ruby");
    expect(result.byKey["greeting.farewell"][0].language).toBe("swift");
  });
});

describe("extractUsages edge cases", () => {
  it("matches $t and i18n.t and tc variants", () => {
    const content = `$t("a.b");\ni18n.t("c.d");\ntc("e.f", 2);\n`;
    const usages = extractUsages(content, "a.ts", "typescript");
    expect(usages.map((u) => u.key)).toEqual(["a.b", "c.d", "e.f"]);
  });

  it("reports correct line numbers across many lines", () => {
    const content = Array.from({ length: 20 }, (_, i) => `// line ${i + 1}`).join("\n") + `\nconst x = t("deep.key");\n`;
    const usages = extractUsages(content, "a.ts", "typescript");
    expect(usages[0].line).toBe(21);
  });

  it("skips node_modules and hidden dirs in scanProject", async () => {
    const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const dir = await mkdtemp(path.join(tmpdir(), "ll-scan-"));
    try {
      await mkdir(path.join(dir, "node_modules", "pkg"), { recursive: true });
      await mkdir(path.join(dir, ".hidden"), { recursive: true });
      await mkdir(path.join(dir, "src"), { recursive: true });
      await writeFile(path.join(dir, "node_modules", "pkg", "a.ts"), `t("skip.me");\n`);
      await writeFile(path.join(dir, ".hidden", "b.ts"), `t("skip.hidden");\n`);
      await writeFile(path.join(dir, "src", "c.ts"), `t("keep.me");\n`);
      const result = await scanProject(dir);
      expect(result.usages.map((u) => u.key)).toEqual(["keep.me"]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
