import { describe, it, expect } from "vitest";
import { VERSION } from "../src/index";

describe("scaffold", () => {
  it("exposes a version", () => {
    expect(VERSION).toBe("0.1.0");
  });
});
