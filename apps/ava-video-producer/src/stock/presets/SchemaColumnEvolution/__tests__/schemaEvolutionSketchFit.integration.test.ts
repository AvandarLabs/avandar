import assert from "node:assert/strict";
import test from "node:test";
import {
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";

const REQUEST = {
  preset: "schema-column-evolution",
  schemaVersion: 1,
} as const;
const SETTLED_FRAME = 150;
const ROUGH_BOX_PATCH = {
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
  ROUGH_BOX_PATCH,
);
const EXPECTED_SLOT_IDS = [
  "phaseLabels.before",
  "phaseLabels.expanded",
  "phaseLabels.later",
  "evidenceLabel",
  "fields.existingLabel",
  "fields.addedLabel",
  ...["earlierRecords.0", "earlierRecords.1", "laterRecord"].flatMap(
    (recordPath) => {
      return ["label", "id", "recordedValue", "addedValue"].map((field) => {
        return `${recordPath}.${field}`;
      });
    },
  ),
];

test("Schema Column Evolution preflight rejects curated text bounded by sketched boxes", () => {
  const report = getRenderedTextFitReport({
    request: REQUEST,
    outerSource: FIGTREE_ROUGH,
  });
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues
      .map(({ slotId, reason, field }) => {
        return [slotId, reason, field];
      })
      .sort(),
    EXPECTED_SLOT_IDS.map((slotId) => {
      return [slotId, "unsupported-geometry", "sketch.box"];
    }).sort(),
  );
});

test("Schema Column Evolution refuses to draw curated text bounded by sketched boxes", () => {
  assert.throws(() => {
    drawStock(REQUEST, FIGTREE_ROUGH, SETTLED_FRAME);
  }, /\/phaseLabels\.before: unsupported-geometry/u);
});

test("Schema Column Evolution admits and draws the sketched header in Classic", () => {
  const outerSource = getSourceWithThemePatch("classic", ROUGH_BOX_PATCH);
  const report = getRenderedTextFitReport({ request: REQUEST, outerSource });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = drawStock(REQUEST, outerSource, SETTLED_FRAME);
  assert.match(markup, /<g[^>]*data-added-header=""[^>]*data-rough-box="3"/u);
  assert.match(markup, /aria-label="Visit mode"/u);
});
