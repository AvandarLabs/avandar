import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCapture } from "../capture.mjs";
import {
  GateError,
  createClearHandler,
  getClickFocusRect,
  getTargetPoint,
  toGateResult,
} from "../lib/segment.mjs";

describe("toGateResult", () => {
  it("normalizes a bare boolean to { ok, detail: null }", () => {
    assert.deepEqual(toGateResult(true), { ok: true, detail: null });
    assert.deepEqual(toGateResult(false), { ok: false, detail: null });
  });

  it("keeps ok and detail from an { ok, detail } result", () => {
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

describe("getTargetPoint", () => {
  const rect = { x: 100, y: 200, width: 300, height: 100 };

  it("defaults to the center of the element rect when no position is passed", () => {
    assert.deepEqual(getTargetPoint({ rect }), { x: 250, y: 250 });
  });

  it("resolves options.position relative to the element's top-left corner", () => {
    assert.deepEqual(getTargetPoint({ rect, position: { x: 20, y: 10 } }), {
      x: 120,
      y: 210,
    });
    assert.deepEqual(getTargetPoint({ rect, position: { x: 0, y: 0 } }), {
      x: 100,
      y: 200,
    });
  });
});

describe("getClickFocusRect", () => {
  const rect = { x: 100, y: 200, width: 800, height: 600 };

  it("uses the element rect when no click position offset is given", () => {
    assert.deepEqual(
      getClickFocusRect({ rect, point: { x: 500, y: 500 }, position: null }),
      rect,
    );
  });

  it("centers a focused box around the offset click point when position is given", () => {
    assert.deepEqual(
      getClickFocusRect({
        rect,
        point: { x: 140, y: 260 },
        position: { x: 40, y: 60 },
      }),
      { x: 116, y: 236, width: 48, height: 48 },
    );
  });
});

describe("createClearHandler", () => {
  it("closes the caption log and clears persisted caption state when caption is not kept", async () => {
    const calls = [];
    let closedCount = 0;
    const clear = createClearHandler({
      captionLog: { close: () => (closedCount += 1) },
      callOverlay: async (...args) => calls.push(args),
    });

    await clear({ keep: [] });

    assert.equal(closedCount, 1);
    assert.deepEqual(calls, [
      ["caption", null, null, "bottom"],
      ["clear", []],
    ]);
  });

  it("keeps the caption log open when keep includes caption", async () => {
    const calls = [];
    let closedCount = 0;
    const clear = createClearHandler({
      captionLog: { close: () => (closedCount += 1) },
      callOverlay: async (...args) => calls.push(args),
    });

    await clear();

    assert.equal(closedCount, 0);
    assert.deepEqual(calls, [["clear", ["caption"]]]);
  });
});

describe("createCapture", () => {
  it("rejects duplicate segment names before opening a second browser context", async () => {
    let createdCount = 0;
    const capture = createCapture({
      browser: {},
      mode: "bug",
      viewport: { width: 1600, height: 1000 },
      rawDir: "/tmp/raw",
      shotsDir: "/tmp/shots",
      segmentFactory: async ({ name }) => {
        createdCount += 1;
        return { name, end: async () => ({ name }) };
      },
    });

    const first = await capture.segment("repro");
    await first.end();

    await assert.rejects(
      () => capture.segment("repro"),
      /Segment name "repro" was already used/,
    );
    assert.equal(createdCount, 1);
  });
});
