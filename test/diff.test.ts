import { describe, it, expect } from "vitest";
import path from "node:path";
import { diffLocales } from "../src/diff.js";

const FIXTURE = path.resolve(__dirname, "../fixtures/sample-app");

describe("diffLocales", () => {
  it("flags missing keys and differences between two locales", async () => {
    const diff = await diffLocales(FIXTURE, "en", "de", { sourceLocale: "en" });
    expect(diff.a).toBe("en");
    expect(diff.b).toBe("de");
    const byKey = Object.fromEntries(diff.entries.map((e) => [e.key, e]));
    expect(byKey["greeting.hello"].status).toBe("different");
    expect(byKey["greeting.farewell"].status).toBe("different");
    expect(byKey["unused.legacy"].status).toBe("missing-b"); // de lacks it
    expect(byKey["nav.home"].status).toBe("different");
    expect(diff.summary.total).toBe(Object.keys(byKey).length);
    expect(diff.summary.missingB).toBeGreaterThan(0);
  });

  it("detects untranslated values equal to source", async () => {
    const diff = await diffLocales(FIXTURE, "en", "fr", { sourceLocale: "en" });
    const byKey = Object.fromEntries(diff.entries.map((e) => [e.key, e]));
    // fr lacks greeting.farewell -> missing-b
    expect(byKey["greeting.farewell"].status).toBe("missing-b");
    // unused.legacy present in both en and fr with different values
    expect(byKey["unused.legacy"].status).toBe("different");
    // untranslated flag: en value equals source for keys present in en
    expect(byKey["nav.home"].untranslatedA).toBe(true);
  });

  it("throws when a locale is missing", async () => {
    await expect(diffLocales(FIXTURE, "en", "xx")).rejects.toThrow(/xx/);
  });
});

describe("diffLocales edge cases", () => {
  it("marks keys missing in both locales", async () => {
    const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const dir = await mkdtemp(path.join(tmpdir(), "ll-diff-"));
    try {
      await mkdir(path.join(dir, "locales"), { recursive: true });
      await writeFile(path.join(dir, "locales", "en.json"), JSON.stringify({ k: "v" }));
      await writeFile(path.join(dir, "locales", "de.json"), JSON.stringify({ other: "x" }));
      const diff = await diffLocales(dir, "en", "de", { sourceLocale: "en" });
      const byKey = Object.fromEntries(diff.entries.map((e) => [e.key, e]));
      expect(byKey["k"].status).toBe("missing-b");
      expect(byKey["other"].status).toBe("missing-a");
      expect(diff.summary.missingB).toBe(1);
      expect(diff.summary.missingA).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("marks identical values as same", async () => {
    const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const dir = await mkdtemp(path.join(tmpdir(), "ll-diff2-"));
    try {
      await mkdir(path.join(dir, "locales"), { recursive: true });
      await writeFile(path.join(dir, "locales", "en.json"), JSON.stringify({ k: "same" }));
      await writeFile(path.join(dir, "locales", "de.json"), JSON.stringify({ k: "same" }));
      const diff = await diffLocales(dir, "en", "de", { sourceLocale: "en" });
      expect(diff.entries[0].status).toBe("same");
      expect(diff.summary.same).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
