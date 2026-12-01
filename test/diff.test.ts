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
