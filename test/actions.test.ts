import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { copyKey, copyValue, copyJsonSnippet, setLocaleValue } from "../src/actions.js";
import { loadLocaleFile } from "../src/ledger.js";

describe("copy actions", () => {
  it("copyKey normalizes", () => {
    expect(copyKey("  hello   world ")).toBe("hello world");
  });
  it("copyValue returns value or throws", () => {
    expect(copyValue({ en: "Hi" }, "en")).toBe("Hi");
    expect(() => copyValue({ en: "" }, "en")).toThrow();
    expect(() => copyValue({}, "de")).toThrow();
  });
  it("copyJsonSnippet includes values", () => {
    const s = copyJsonSnippet("greeting", { en: "Hi", de: "Hallo" });
    const parsed = JSON.parse(s);
    expect(parsed.key).toBe("greeting");
    expect(parsed.values).toEqual({ en: "Hi", de: "Hallo" });
  });
  it("copyJsonSnippet with locale", () => {
    const s = copyJsonSnippet("greeting", { en: "Hi" }, { locale: "en" });
    expect(JSON.parse(s)).toEqual({ key: "greeting", en: "Hi" });
  });
});

describe("setLocaleValue", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "ll-actions-"));
    await mkdir(path.join(dir, "locales"), { recursive: true });
    await writeFile(path.join(dir, "locales", "en.json"), JSON.stringify({ greeting: "Hi", nested: { a: "1" } }, null, 2));
    await writeFile(path.join(dir, "locales", "de.json"), JSON.stringify({ greeting: "Hallo" }, null, 2));
  });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it("sets a value and saves back", async () => {
    const r = await setLocaleValue(dir, "de", "greeting", "Guten Tag");
    expect(r.value).toBe("Guten Tag");
    const loaded = await loadLocaleFile(path.join(dir, "locales", "de.json"), "de");
    expect(loaded.values.greeting).toBe("Guten Tag");
  });
  it("sets a nested key", async () => {
    await setLocaleValue(dir, "en", "nested.a", "2");
    const loaded = await loadLocaleFile(path.join(dir, "locales", "en.json"), "en");
    expect(loaded.values["nested.a"]).toBe("2");
  });
  it("deletes key when value is empty", async () => {
    await setLocaleValue(dir, "de", "greeting", "");
    const loaded = await loadLocaleFile(path.join(dir, "locales", "de.json"), "de");
    expect(loaded.values.greeting).toBeUndefined();
  });
  it("throws for unknown locale", async () => {
    await expect(setLocaleValue(dir, "xx", "k", "v")).rejects.toThrow();
  });
});

describe("setLocaleValue flat layout preservation", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "ll-flat-"));
    await mkdir(path.join(dir, "locales"), { recursive: true });
    await writeFile(path.join(dir, "locales", "fr.json"), JSON.stringify({ "greeting.hello": "Bonjour", "nav.home": "Accueil" }, null, 2));
  });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it("keeps flat keys flat and preserves order", async () => {
    await setLocaleValue(dir, "fr", "nav.home", "Accueil!");
    const raw = JSON.parse(await readFile(path.join(dir, "locales", "fr.json"), "utf8"));
    expect(Object.keys(raw)).toEqual(["greeting.hello", "nav.home"]);
    expect(raw["nav.home"]).toBe("Accueil!");
  });
  it("appends new flat key at end", async () => {
    await setLocaleValue(dir, "fr", "errors.notFound", "Introuvable");
    const raw = JSON.parse(await readFile(path.join(dir, "locales", "fr.json"), "utf8"));
    expect(Object.keys(raw)).toEqual(["greeting.hello", "nav.home", "errors.notFound"]);
  });
  it("removes key cleanly from flat file", async () => {
    await setLocaleValue(dir, "fr", "nav.home", "");
    const raw = JSON.parse(await readFile(path.join(dir, "locales", "fr.json"), "utf8"));
    expect(raw["nav.home"]).toBeUndefined();
    expect(Object.keys(raw)).toEqual(["greeting.hello"]);
  });
});
