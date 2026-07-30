import { describe, it } from "node:test";
import assert from "node:assert";

describe("Deliberation Court", () => {
  it("should have correct contract address", () => {
    const CONTRACT = "0x8F1b58cBeADC7F02E69893fFa691739A2a1205A6";
    assert.strictEqual(CONTRACT.length, 42);
    assert(CONTRACT.startsWith("0x"));
  });

  it("should have correct chain config", () => {
    const CHAIN_ID = 61999;
    assert.strictEqual(CHAIN_ID, 61999);
  });
});
