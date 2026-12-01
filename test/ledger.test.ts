import { describe, it, expect } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildLedger, loadLocales, normalizeKey } from "../src/ledger.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.resolve(here, "../fixtures/sample-app");

describe("ledger", () => {
  it("loads locale files and flattens nested keys", async () => {
    const locales = await loadLocales(fixture);
    expect(locales.map((l) => l.locale).sort()).toEqual(["de", "en", "fr"]);
    const en = locales.find((l) => l.locale === "en")!;
    expect(en.values["greeting.hello"]).toBe("Hello, {name}!");
  });

  it("builds entries with missing/unused/stale status", async () => {
    const ledger = await buildLedger(fixture);
    const byKey = Object.fromEntries(ledger.entries.map((e) => [e.key, e]));
    // unused.legacy exists in en/fr but no code usage
    expect(byKey["unused.legacy"].unused).toBe(true);
    expect(byKey["unused.legacy"].stale).toBe(true);
    // nav.settings used in code but missing in fr
    expect(byKey["nav.settings"].missingLocales).toContain("fr");
    expect(byKey["nav.settings"].unused).toBe(false);
    // greeting.farewell missing in fr
    expect(byKey["greeting.farewell"].missingLocales).toContain("fr");
    // used keys have usages
    expect(byKey["nav.home"].usages.length).toBeGreaterThan(0);
  });

  it("normalizes keys", () => {
    expect(normalizeKey("  a  b\tc ")).toBe("a b c");
  });
});
