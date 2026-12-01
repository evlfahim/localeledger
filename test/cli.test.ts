import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const fixture = path.join(root, "fixtures", "sample-app");

function cli(args: string[]): string {
  return execFileSync("npx", ["tsx", "src/cli.ts", ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

describe("CLI", () => {
  it("scan lists usages", () => {
    const out = cli(["scan", "--root", fixture]);
    expect(out).toContain("greeting.hello");
  });
  it("stale lists stale keys", () => {
    const out = cli(["stale", "--root", fixture]);
    expect(out).toContain("unused.legacy");
  });
  it("diff prints summary", () => {
    const out = cli(["diff", "--root", fixture, "--locale-a", "en", "--locale-b", "de"]);
    expect(out).toContain("Diff en vs de");
  });
  it("propose --json emits an array", () => {
    const out = cli(["propose", "--root", fixture, "--json"]);
    const arr = JSON.parse(out);
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBeGreaterThan(0);
  });
});

describe("CLI propose --dry-run", () => {
  it("prints preview and does not modify fixture files", () => {
    const before = execFileSync("git", ["status", "--porcelain", "fixtures/sample-app"], { cwd: root, encoding: "utf8" });
    const out = cli(["propose", "--root", fixture, "--accept", "--dry-run"]);
    expect(out).toContain("Dry run");
    const after = execFileSync("git", ["status", "--porcelain", "fixtures/sample-app"], { cwd: root, encoding: "utf8" });
    expect(after).toBe(before);
  });
});
