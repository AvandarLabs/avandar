import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT } from "../ProseMeasurementLedger.fixtures";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../../contracts/StockContract.types";

const REQUEST = {
  preset: "prose-measurement-ledger",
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

const MOTION_PATCH = {
  other: {
    video: {
      semantic: {
        motion: {
          easingProfile: "authored",
          travel: { easing: [0.34, 2, 0, 2] },
        },
      },
    },
  },
};

function _getTheme({
  themeId,
  patch,
}: Readonly<{ themeId: string; patch: VideoThemePatch }>) {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [patch],
  });
}

type AssertCuratedRejectionOptions = {
  request: StockRequest;
  patch: VideoThemePatch;
  frame: number;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  themeField: string;
  drawError: RegExp;
};

function _assertCuratedRejection({
  request,
  patch,
  frame,
  slotId,
  fieldPath,
  themeField,
  drawError,
}: Readonly<AssertCuratedRejectionOptions>): void {
  const theme = _getTheme({ themeId: "figtree-studio", patch });
  const outerSource = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  const published = getStockRequestTextFitReport({ request, theme });
  const publishedIssue = published.issues.find((issue) => {
    return issue.slotId === slotId;
  });
  assert.equal(published.ok, false);
  assert.equal(publishedIssue?.reason, "unsupported-geometry");
  assert.deepEqual(publishedIssue.fieldPath, ["input", ...fieldPath]);
  const exact = getRenderedTextFitReport({
    request,
    outerSource,
    frames: [frame],
  });
  const exactIssue = exact.issues.find((issue) => {
    return issue.slotId === slotId;
  });
  assert.equal(exactIssue?.reason, "unsupported-geometry");
  assert.equal(exactIssue.field, themeField);
  assert.deepEqual(exactIssue.fieldPath, fieldPath);
  assert.throws(drawStock.bind(null, request, outerSource, frame), drawError);
}

function _assertClassicDraws({
  request,
  patch,
  frame,
  marker,
}: Readonly<{
  request: StockRequest;
  patch: VideoThemePatch;
  frame: number;
  marker: RegExp;
}>): void {
  const theme = _getTheme({ themeId: "classic", patch });
  assert.equal(getStockRequestTextFitReport({ request, theme }).ok, true);
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  assert.match(drawStock(request, source, frame), marker);
}

test("ProseMeasurementLedger refuses curated text inside its rough box", () => {
  _assertCuratedRejection({
    request: REQUEST,
    patch: ROUGH_PATCH,
    frame: 150,
    slotId: "observations.subject.label",
    fieldPath: ["fragments", 0, "role"],
    themeField: "sketch.box",
    drawError:
      /observations\.subject\.label: unsupported-geometry \(field fragments\.0\.role\)/u,
  });
});

test("ProseMeasurementLedger preserves Classic paint with rough box geometry", () => {
  _assertClassicDraws({
    request: REQUEST,
    patch: ROUGH_PATCH,
    frame: 150,
    marker: /data-rough-box="2"/u,
  });
});

test("ProseMeasurementLedger rejects the off-sample travel curve in publication preflight", () => {
  _assertCuratedRejection({
    request: REQUEST,
    patch: MOTION_PATCH,
    frame: 78,
    slotId: "observations.unit.value",
    fieldPath: ["fragments", 3, "text"],
    themeField: "motion.travel.easing",
    drawError:
      /observations\.\w+\.(?:movingLabel|value): unsupported-geometry \(field fragments\.\d+\.(?:role|text)\)/u,
  });
});

test("ProseMeasurementLedger retains Classic drawing under the authored travel curve", () => {
  _assertClassicDraws({
    request: REQUEST,
    patch: MOTION_PATCH,
    frame: 78,
    marker: /data-transfer-role="unit"/u,
  });
});
