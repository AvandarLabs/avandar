import assert from "node:assert/strict";
import test from "node:test";
import { ContinuityTimeline } from "./ContinuityTimeline";
// An additive schedule would shift every caption after the first handoff.
test("incoming beats start inside the outgoing beat's overlap", () => {
  const result = ContinuityTimeline.getContinuityTimeline([
    { duration: 300, transition: { frames: 0 } },
    { duration: 240, transition: { frames: 24 } },
    { duration: 180, transition: { frames: 18 } },
  ]);
  assert.deepEqual(
    result.map(({ start, end }) => {
      return [start, end];
    }),
    [
      [0, 300],
      [276, 516],
      [498, 678],
    ],
  );
});
test("a beat cannot be swallowed by its two adjacent transitions", () => {
  assert.throws(() => {
    return ContinuityTimeline.getContinuityTimeline([
      { duration: 100, transition: { frames: 0 } },
      { duration: 30, transition: { frames: 20 } },
      { duration: 100, transition: { frames: 20 } },
    ]);
  }, /overlap/);
});
test("a long film beat holds the resolved stock pose instead of replaying its reset", () => {
  assert.equal(ContinuityTimeline.sampleStockFrame({ frame: 0 }), 12);
  assert.equal(ContinuityTimeline.sampleStockFrame({ frame: 180 }), 150);
  assert.equal(ContinuityTimeline.sampleStockFrame({ frame: 900 }), 150);
  assert.equal(ContinuityTimeline.sampleStockFrame({ frame: -30 }), 12);
});
test("a diagram without a clock starts with its beat, on every whole and half frame", () => {
  Array.from({ length: 480 }, (_, index) => {
    return index / 2 - 20;
  }).forEach((frame) => {
    [120, 150, 165].forEach((settleFrame) => {
      assert.equal(
        ContinuityTimeline.sampleStockFrame({ frame, settleFrame }),
        Math.min(settleFrame, 12 + Math.max(0, frame) * 0.85),
        `f${frame} settling at ${settleFrame}`,
      );
    });
  });
});
test("a held diagram stays on one stock frame until its release, then plays at the shared rate", () => {
  const clock = { holdFrame: 39, releaseAt: 24 };
  [-5, 0, 0.5, 12, 23.5, 24].forEach((frame) => {
    assert.equal(
      ContinuityTimeline.sampleStockFrame({ frame, clock }),
      39,
      `f${frame}`,
    );
  });
  assert.equal(
    ContinuityTimeline.sampleStockFrame({ frame: 25, clock }),
    39.85,
  );
  assert.equal(ContinuityTimeline.sampleStockFrame({ frame: 34, clock }), 47.5);
  assert.equal(ContinuityTimeline.sampleStockFrame({ frame: 239, clock }), 150);
});
test("a diagram held on its settled frame never moves", () => {
  const clock = { holdFrame: 150, releaseAt: 24 };
  [0, 24, 25, 200].forEach((frame) => {
    assert.equal(ContinuityTimeline.sampleStockFrame({ frame, clock }), 150);
  });
});
test("product reading holds never run past the authored fixture segment", () => {
  assert.equal(
    ContinuityTimeline.getProductFrame({
      frame: 0,
      segment: { fromFrame: 290, toFrame: 619, leadIn: 30 },
    }),
    290,
  );
  assert.equal(
    ContinuityTimeline.getProductFrame({
      frame: 100,
      segment: { fromFrame: 290, toFrame: 619, leadIn: 30 },
    }),
    360,
  );
  assert.equal(
    ContinuityTimeline.getProductFrame({
      frame: 800,
      segment: { fromFrame: 290, toFrame: 619, leadIn: 30 },
    }),
    619,
  );
});
test("transition speed changes overlap in the same timeline used by narration", () => {
  const beats = [
    { duration: 100, transition: { frames: 0 } },
    { duration: 100, transition: { frames: 20, motion: { speed: 0.5 } } },
  ];
  assert.deepEqual(ContinuityTimeline.getContinuityTimeline(beats), [
    { start: 0, end: 100 },
    { start: 60, end: 160 },
  ]);
});
