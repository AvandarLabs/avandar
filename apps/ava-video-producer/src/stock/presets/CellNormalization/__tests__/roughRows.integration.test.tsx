import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import {
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT } from "../CellNormalization.fixtures";
import { CleanupRetainedValue } from "../CleanupRetainedValue";
import { propEq } from "@avandar/utils";

const FRAME = 151;
const REQUEST = {
  preset: "cell-normalization",
  schemaVersion: 1,
  input: DEFAULT_INPUT,
} as const;
const ROUGH_PATCH = {
  other: {
    video: {
      semantic: {
        sketch: { box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
      },
    },
  },
};
const FIGTREE_ROUGH = getSourceWithThemePatch("figtree-studio", ROUGH_PATCH);

test("Cell Normalization preflight reports the authored fields inside rough rows", () => {
  const report = getRenderedTextFitReport({
    request: REQUEST,
    outerSource: FIGTREE_ROUGH,
    frames: [FRAME],
  });
  assert.equal(report.ok, false);
  const witnesses = [
    { slotId: "rows.0.before", fieldPath: ["rows", 0, "before"] },
    { slotId: "rows.2.retained", fieldPath: ["rows", 2, "before"] },
  ];
  witnesses.forEach(({ slotId, fieldPath }) => {
    const issue = report.issues.find(propEq("slotId", slotId));
    assert.equal(issue?.reason, "unsupported-geometry");
    assert.equal(issue.field, "sketch.box");
    assert.deepEqual(issue.fieldPath, fieldPath);
  });
});

test("Cell Normalization drawing refuses the original literal in a rough row", () => {
  assert.throws(() => {
    return drawStock(REQUEST, FIGTREE_ROUGH, FRAME);
  }, /rows\.0\.before: unsupported-geometry/u);
});

test("Cell Normalization drawing refuses the retained literal in a rough row", () => {
  assert.throws(() => {
    return renderToStaticMarkup(
      <VideoThemeProvider source={FIGTREE_ROUGH} element="none">
        <CleanupRetainedValue
          input={DEFAULT_INPUT}
          row={DEFAULT_INPUT.rows[2]}
          frame={FRAME}
          rowText={{
            index: 2,
            container: {
              left: 64,
              top: 0,
              width: 832,
              height: 82,
              radius: 3,
              stroke: 0.5,
            },
            offset: { x: 0, y: 318 },
          }}
        />
      </VideoThemeProvider>,
    );
  }, /rows\.2\.retained: unsupported-geometry \(field rows\.2\.before\)/u);
});

test("Cell Normalization Classic still admits and draws rough rows", () => {
  const source = getSourceWithThemePatch("classic", ROUGH_PATCH);
  const report = getRenderedTextFitReport({
    request: REQUEST,
    outerSource: source,
    frames: [FRAME],
  });
  assert.equal(report.ok, true);
  assert.match(drawStock(REQUEST, source, FRAME), /data-rough-box="2"/u);
});
