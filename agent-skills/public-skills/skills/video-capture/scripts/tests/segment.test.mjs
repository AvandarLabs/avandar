import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCapture } from "../capture.mjs";
import {
  GateError,
  createClearHandler,
  getClickFocusRect,
  getTargetPoint,
  isRectInViewport,
  normalizeViewport,
  toGateResult,
} from "../lib/segment.mjs";

describe("toGateResult", () => {
  it("normalizes strict booleans to { ok, detail: null }", () => {
    assert.deepEqual(toGateResult(true), { ok: true, detail: null });
    assert.deepEqual(toGateResult(false), { ok: false, detail: null });
    assert.deepEqual(toGateResult("false"), { ok: false, detail: null });
    assert.deepEqual(toGateResult(1), { ok: false, detail: null });
  });

  it("requires strict boolean ok on { ok, detail } results", () => {
    assert.deepEqual(toGateResult({ ok: true, detail: "matched" }), {
      ok: true,
      detail: "matched",
    });
    assert.deepEqual(toGateResult({ ok: false, detail: "binding cleared" }), {
      ok: false,
      detail: "binding cleared",
    });
    assert.deepEqual(toGateResult({ ok: "false", detail: "truthy string" }), {
      ok: false,
      detail: "truthy string",
    });
  });
});

describe("normalizeViewport", () => {
  it("rounds odd dimensions down to even integers", () => {
    assert.deepEqual(normalizeViewport({ width: 801, height: 603 }), {
      width: 800,
      height: 602,
    });
    assert.deepEqual(normalizeViewport({ width: 1600, height: 1000 }), {
      width: 1600,
      height: 1000,
    });
  });

  it("rejects non-finite or too-small dimensions", () => {
    for (const bad of [
      null,
      { width: 0, height: 600 },
      { width: 1, height: 600 },
      { width: -10, height: 600 },
      { width: Number.NaN, height: 600 },
    ]) {
      assert.throws(() => normalizeViewport(bad), /Viewport|Invalid viewport/);
    }
  });
});

describe("isRectInViewport", () => {
  const viewport = { width: 1600, height: 1000 };

  it("returns true when a non-empty rect intersects the viewport", () => {
    assert.equal(
      isRectInViewport({
        rect: { x: 100, y: 200, width: 200, height: 40 },
        viewport,
      }),
      true,
    );
    assert.equal(
      isRectInViewport({
        rect: { x: -20, y: 10, width: 50, height: 40 },
        viewport,
      }),
      true,
    );
  });

  it("returns false when a rect is completely outside or zero-sized", () => {
    assert.equal(
      isRectInViewport({
        rect: { x: -200, y: 10, width: 100, height: 40 },
        viewport,
      }),
      false,
    );
    assert.equal(
      isRectInViewport({
        rect: { x: 1600, y: 10, width: 100, height: 40 },
        viewport,
      }),
      false,
    );
    assert.equal(
      isRectInViewport({
        rect: { x: 100, y: 100, width: 0, height: 40 },
        viewport,
      }),
      false,
    );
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

  it("resolves options.position relative to the element's padding-box corner", () => {
    assert.deepEqual(getTargetPoint({ rect, position: { x: 20, y: 10 } }), {
      x: 120,
      y: 210,
    });
    assert.deepEqual(
      getTargetPoint({
        rect,
        position: { x: 20, y: 10 },
        borderOffset: { left: 4, top: 6 },
      }),
      { x: 124, y: 216 },
    );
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
  it("closes the caption log and clears caption state when caption is not kept", async () => {
    const calls = [];
    let closedCount = 0;
    let clearedCallbackCount = 0;
    const clear = createClearHandler({
      captionLog: { close: () => (closedCount += 1) },
      callOverlay: async (...args) => calls.push(args),
      onCaptionClear: () => {
        clearedCallbackCount += 1;
      },
    });

    await clear({ keep: [] });

    assert.equal(closedCount, 1);
    assert.equal(clearedCallbackCount, 1);
    assert.deepEqual(calls, [
      ["caption", null, null, "bottom"],
      ["clear", []],
    ]);
  });

  it("keeps the caption log open when keep includes caption", async () => {
    const calls = [];
    let closedCount = 0;
    let clearedCallbackCount = 0;
    const clear = createClearHandler({
      captionLog: { close: () => (closedCount += 1) },
      callOverlay: async (...args) => calls.push(args),
      onCaptionClear: () => {
        clearedCallbackCount += 1;
      },
    });

    await clear();

    assert.equal(closedCount, 0);
    assert.equal(clearedCallbackCount, 0);
    assert.deepEqual(calls, [["clear", ["caption"]]]);
  });
});

describe("createCapture", () => {
  it("rejects duplicate and unsafe segment names before creating a segment", async () => {
    let createdCount = 0;
    const capture = createCapture({
      browser: {},
      mode: "bug",
      viewport: { width: 1601, height: 1000 },
      rawDir: "/tmp/raw",
      shotsDir: "/tmp/shots",
      segmentFactory: async ({ name }) => {
        createdCount += 1;
        return { name, end: async () => ({ name }) };
      },
    });

    assert.deepEqual(capture.viewport, { width: 1600, height: 1000 });
    await assert.rejects(
      () => capture.segment("../escape"),
      /Invalid segment name/,
    );

    const first = await capture.segment("repro");
    await first.end();

    await assert.rejects(
      () => capture.segment("repro"),
      /Segment name "repro" was already used/,
    );
    assert.equal(createdCount, 1);
  });

  it("makes repeated segment.end() calls idempotent", async () => {
    let endCalls = 0;
    const capture = createCapture({
      browser: {},
      mode: "bug",
      viewport: { width: 1600, height: 1000 },
      rawDir: "/tmp/raw",
      shotsDir: "/tmp/shots",
      segmentFactory: async ({ name }) => {
        return {
          name,
          end: async () => {
            endCalls += 1;
            return { name, trimStart: 0, trimEnd: 2 };
          },
        };
      },
    });

    const shot = await capture.segment("repro");
    const [first, second] = await Promise.all([shot.end(), shot.end()]);
    const third = await shot.end();

    assert.equal(endCalls, 1);
    assert.equal(capture.segments.length, 1);
    assert.deepEqual(first, second);
    assert.deepEqual(second, third);
  });
});
