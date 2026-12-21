import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GateError, toGateResult } from "../lib/segment.mjs";

describe("toGateResult", () => {
  it("accepts a bare boolean", () => {
    assert.deepEqual(toGateResult(true), { ok: true, detail: null });
    assert.deepEqual(toGateResult(false), { ok: false, detail: null });
  });

  it("accepts { ok, detail }", () => {
    assert.deepEqual(toGateResult({ ok: false, detail: "binding cleared" }), {
      ok: false,
      detail: "binding cleared",
    });
  });
});

describe("GateError", () => {
  it("names the gate and what it found", () => {
    const error = new GateError("bound", "geoBinding is empty");
    assert.equal(error.message, 'Gate "bound" failed: geoBinding is empty');
  });
});
