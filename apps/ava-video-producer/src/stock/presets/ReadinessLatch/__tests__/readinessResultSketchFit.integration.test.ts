import assert from "node:assert/strict";
import test from "node:test";
import {
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";

const REQUEST = { preset: "readiness-latch", schemaVersion: 1 } as const;
const RELEASE_FRAME = 150;
const ROUGH_PANEL_PATCH = {
  other: {
    video: {
      semantic: {
        sketch: {
          box: { roughness: 3, bowing: 10, seed: 22, randomness: 10 },
        },
      },
    },
  },
};
const FIGTREE_ROUGH = getSourceWithThemePatch(
  "figtree-studio",
  ROUGH_PANEL_PATCH,
);

test("Readiness Latch preflight reports unsupported geometry for a sketched result panel", () => {
  const report = getRenderedTextFitReport({
    request: REQUEST,
    outerSource: FIGTREE_ROUGH,
  });
  assert.equal(report.ok, false);
  assert.partialDeepStrictEqual(report.issues, [
    {
      slotId: "sharedAction",
      fieldPath: ["sharedAction"],
      reason: "unsupported-geometry",
      field: "sketch.box",
    },
  ]);
});

test("Readiness Latch refuses to draw curated text inside a sketched result panel", () => {
  assert.throws(() => {
    drawStock(REQUEST, FIGTREE_ROUGH, RELEASE_FRAME);
  }, /\/sharedAction: unsupported-geometry/u);
});

test("Readiness Latch admits and draws its sketched result panel in Classic", () => {
  const outerSource = getSourceWithThemePatch("classic", ROUGH_PANEL_PATCH);
  const report = getRenderedTextFitReport({ request: REQUEST, outerSource });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = drawStock(REQUEST, outerSource, RELEASE_FRAME);
  assert.match(markup, /<g[^>]*data-result="single"[^>]*data-rough-box="3"/u);
  assert.match(markup, /aria-label="Example curtain cue"/u);
});
