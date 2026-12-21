import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import {
  drawStock,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { DEFAULT_INPUT } from "../MapClusterUnfold.fixtures";
import type { VideoThemeSnapshot } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { StockRequest } from "../../../contracts/StockContract.types";

const PRESET = "map-cluster-unfold";
const TRANSIENT_COUNT_FRAME = 119;
const TRANSIENT_BADGE = /data-location-count="2"/u;
const REQUEST = {
  preset: PRESET,
  schemaVersion: 1,
  input: {
    ...DEFAULT_INPUT,
    showMemberIds: false,
    points: [
      { id: "s", label: "Stationary", x: 50, y: 50, clusterId: "a" },
      { id: "m", label: "Moving", x: 10, y: 50, clusterId: "b" },
      { id: "o", label: "Other", x: 70, y: 80, clusterId: "c" },
    ],
    clusters: [
      { id: "a", label: "A", x: 50, y: 50 },
      { id: "b", label: "B", x: 90, y: 50 },
      { id: "c", label: "C", x: 70, y: 80 },
    ],
  },
} satisfies StockRequest;

function _makeStudioTheme(size: string): VideoThemeSnapshot {
  return {
    themeId: "figtree-studio",
    documents: [],
    patches: [{ fontSizes: { "3xs": size } }],
  };
}

test("sampled preflight measures the transient stationary badge", () => {
  const theme = _makeStudioTheme("19.05px");
  const source = getSourceWithThemePatch(theme.themeId, theme.patches[0]);
  [110, 118, 120, 130].forEach((frame) => {
    assert.doesNotMatch(drawStock(REQUEST, source, frame), TRANSIENT_BADGE);
  });
  assert.throws(() => {
    drawStock(REQUEST, source, TRANSIENT_COUNT_FRAME);
  }, /locations\.stationary\.0: height-overflow/u);
  const report = getStockRequestTextFitReport({ request: REQUEST, theme });
  assert.equal(report.ok, false, "sampled preflight must reject the count");
  assert.partialDeepStrictEqual(report.issues, [
    { slotId: "locations.stationary.0", reason: "height-overflow" },
  ]);
});

test("admitted stationary counts paint only when two points coincide", () => {
  const classic = { ..._makeStudioTheme("19.05px"), themeId: "classic" };
  [classic, _makeStudioTheme("19px")].forEach((theme) => {
    const source = getSourceWithThemePatch(theme.themeId, theme.patches[0]);
    const report = getStockRequestTextFitReport({ request: REQUEST, theme });
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    assert.doesNotMatch(drawStock(REQUEST, source, 118), TRANSIENT_BADGE);
    assert.match(
      drawStock(REQUEST, source, TRANSIENT_COUNT_FRAME),
      TRANSIENT_BADGE,
    );
    assert.doesNotMatch(drawStock(REQUEST, source, 120), TRANSIENT_BADGE);
  });
});
