import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { proposeEdits, acceptProposal, rejectProposal } from "../src/propose.js";

async function makeProject() {
  const dir = await mkdtemp(path.join(tmpdir(), "ll-propose-"));
  await mkdir(path.join(dir, "locales"), { recursive: true });
  await mkdir(path.join(dir, "src"), { recursive: true });
  await writeFile(path.join(dir, "locales", "en.json"), JSON.stringify({ greeting: "Hello", farewell: "Bye", unused: "Old" }, null, 2));
  await writeFile(path.join(dir, "locales", "de.json"), JSON.stringify({ greeting: "Hallo" }, null, 2));
  await writeFile(path.join(dir, "src", "app.ts"), `t("greeting");\nt("farewell");\n`);
  return dir;
}

describe("proposeEdits", () => {
  let dir: string;
  beforeEach(async () => { dir = await makeProject(); });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it("proposes source fallback for missing locale value", async () => {
    const proposals = await proposeEdits(dir);
    const p = proposals.find((x) => x.key === "farewell" && x.locale === "de");
    expect(p).toBeDefined();
    expect(p!.value).toBe("Bye");
    expect(p!.source).toBe("heuristic");
  });

  it("proposes removal for unused key", async () => {
    const proposals = await proposeEdits(dir);
    const p = proposals.find((x) => x.key === "unused" && x.action === "remove");
    expect(p).toBeDefined();
  });

  it("uses LLM hook when provided", async () => {
    const proposals = await proposeEdits(dir, { llm: async () => "Tschüss" });
    const p = proposals.find((x) => x.key === "farewell" && x.locale === "de");
    expect(p!.value).toBe("Tschüss");
    expect(p!.source).toBe("llm");
  });

  it("falls back to heuristic when LLM throws", async () => {
    const proposals = await proposeEdits(dir, { llm: async () => { throw new Error("nope"); } });
    const p = proposals.find((x) => x.key === "farewell" && x.locale === "de");
    expect(p!.source).toBe("heuristic");
  });
});

describe("acceptProposal / rejectProposal", () => {
  let dir: string;
  beforeEach(async () => { dir = await makeProject(); });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it("accept writes value back to locale file", async () => {
    const proposals = await proposeEdits(dir);
    const p = proposals.find((x) => x.key === "farewell" && x.locale === "de")!;
    const r = await acceptProposal(dir, p);
    expect(r.applied).toBe(true);
    const de = JSON.parse(await readFile(path.join(dir, "locales", "de.json"), "utf8"));
    expect(de.farewell).toBe("Bye");
  });

  it("accept remove deletes key from all locales", async () => {
    const proposals = await proposeEdits(dir);
    const p = proposals.find((x) => x.key === "unused" && x.action === "remove")!;
    await acceptProposal(dir, p);
    const en = JSON.parse(await readFile(path.join(dir, "locales", "en.json"), "utf8"));
    expect(en.unused).toBeUndefined();
  });

  it("reject leaves files unchanged", async () => {
    const before = await readFile(path.join(dir, "locales", "de.json"), "utf8");
    const proposals = await proposeEdits(dir);
    const p = proposals.find((x) => x.key === "farewell" && x.locale === "de")!;
    rejectProposal(p);
    const after = await readFile(path.join(dir, "locales", "de.json"), "utf8");
    expect(after).toBe(before);
  });
});

describe("proposeEdits edge cases", () => {
  let dir: string;
  beforeEach(async () => { dir = await makeProject(); });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it("filters proposals by keys option", async () => {
    const proposals = await proposeEdits(dir, { keys: ["farewell"] });
    expect(proposals.every((p) => p.key === "farewell")).toBe(true);
  });

  it("proposes stale source-locale majority-vote when source is missing", async () => {
    const { writeFile: wf, readFile: rf } = await import("node:fs/promises");
    await wf(path.join(dir, "locales", "en.json"), JSON.stringify({ greeting: "Hello", farewell: "", unused: "Old" }));
    await wf(path.join(dir, "locales", "de.json"), JSON.stringify({ greeting: "Hallo", farewell: "Tschüss" }));
    const proposals = await proposeEdits(dir);
    const p = proposals.find((x) => x.key === "farewell" && x.locale === "en");
    expect(p).toBeDefined();
    expect(p!.value).toBe("Tschüss");
  });
});
