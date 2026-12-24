import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GateError,
  makeGateResultFromCheckValue,
} from "../lib/segment/gate-result.mjs";

describe("makeGateResultFromCheckValue", () => {
  it("passes a bare check value only when it is exactly true", () => {
    assert.deepEqual(makeGateResultFromCheckValue(true), {
      ok: true,
      detail: null,
    });
    assert.deepEqual(makeGateResultFromCheckValue(false), {
      ok: false,
      detail: null,
    });
    assert.deepEqual(makeGateResultFromCheckValue("false"), {
      ok: false,
      detail: null,
    });
    assert.deepEqual(makeGateResultFromCheckValue(1), {
      ok: false,
      detail: null,
    });
  });

  it("passes a { ok, detail } result only when ok is exactly true, keeping its detail", () => {
    assert.deepEqual(
      makeGateResultFromCheckValue({ ok: true, detail: "matched" }),
      {
        ok: true,
        detail: "matched",
      },
    );
    assert.deepEqual(
      makeGateResultFromCheckValue({ ok: false, detail: "binding cleared" }),
      {
        ok: false,
        detail: "binding cleared",
      },
    );
    assert.deepEqual(
      makeGateResultFromCheckValue({ ok: "false", detail: "truthy string" }),
      {
        ok: false,
        detail: "truthy string",
      },
    );
  });
});

describe("GateError", () => {
  it("names the gate and what it found", () => {
    const error = new GateError("bound", "geoBinding is empty");
    assert.equal(error.message, 'Gate "bound" failed: geoBinding is empty');
  });
});
