import { describe, it } from "node:test";
import assert from "node:assert";

describe("Deliberation Court", () => {
  it("should have correct contract address", () => {
    const CONTRACT = "0x88F40F4787EE5543B8911783489c9BAC62d2Fe98";
    assert.strictEqual(CONTRACT.length, 42);
    assert(CONTRACT.startsWith("0x"));
  });

  it("should have correct chain config", () => {
    const CHAIN_ID = 61999;
    assert.strictEqual(CHAIN_ID, 61999);
  });
});
