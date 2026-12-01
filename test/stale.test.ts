import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildLedger } from "../src/ledger.js";

async function makeProject(files: Record<string, string>, srcFiles: Record<string, string>) {
  const dir = await mkdtemp(path.join(tmpdir(), "ll-stale-"));
  await mkdir(path.join(dir, "locales"), { recursive: true });
  await mkdir(path.join(dir, "src"), { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    await writeFile(path.join(dir, "locales", name), content);
  }
  for (const [name, content] of Object.entries(srcFiles)) {
    await writeFile(path.join(dir, "src", name), content);
  }
  return dir;
}

describe("stale detection", () => {
  let dir: string;
  afterEach(async () => { if (dir) await rm(dir, { recursive: true, force: true }); });

  it("marks unused keys as stale", async () => {
    dir = await makeProject(
      { "en.json": JSON.stringify({ used: "U", unused: "X" }) },
      { "a.ts": `t("used");\n` }
    );
    const ledger = await buildLedger(dir);
    const byKey = Object.fromEntries(ledger.entries.map((e) => [e.key, e]));
    expect(byKey["unused"].stale).toBe(true);
    expect(byKey["unused"].unused).toBe(true);
    expect(byKey["used"].stale).toBe(false);
  });

  it("marks keys missing in the source locale as stale", async () => {
    dir = await makeProject(
      {
        "en.json": JSON.stringify({ used: "U" }),
        "de.json": JSON.stringify({ used: "U", extra: "E" }),
      },
      { "a.ts": `t("used");\nt("extra");\n` }
    );
    const ledger = await buildLedger(dir);
    const byKey = Object.fromEntries(ledger.entries.map((e) => [e.key, e]));
    expect(byKey["extra"].stale).toBe(true);
    expect(byKey["extra"].unused).toBe(false);
    expect(byKey["used"].stale).toBe(false);
  });

  it("marks keys with empty source value as stale", async () => {
    dir = await makeProject(
      { "en.json": JSON.stringify({ used: "" }) },
      { "a.ts": `t("used");\n` }
    );
    const ledger = await buildLedger(dir);
    expect(ledger.entries[0].stale).toBe(true);
  });

  it("reports missingLocales for keys absent in some locales", async () => {
    dir = await makeProject(
      {
        "en.json": JSON.stringify({ k: "v" }),
        "de.json": JSON.stringify({}),
        "fr.json": JSON.stringify({ k: "v" }),
      },
      { "a.ts": `t("k");\n` }
    );
    const ledger = await buildLedger(dir);
    const entry = ledger.entries.find((e) => e.key === "k")!;
    expect(entry.missingLocales).toEqual(["de"]);
  });

  it("includes keys used in code but absent from all locale files", async () => {
    dir = await makeProject(
      { "en.json": JSON.stringify({}) },
      { "a.ts": `t("ghost");\n` }
    );
    const ledger = await buildLedger(dir);
    const entry = ledger.entries.find((e) => e.key === "ghost")!;
    expect(entry).toBeDefined();
    expect(entry.stale).toBe(true);
    expect(entry.missingLocales).toEqual(["en"]);
  });
});
