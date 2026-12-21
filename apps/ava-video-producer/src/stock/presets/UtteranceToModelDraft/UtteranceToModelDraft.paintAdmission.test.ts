import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT, fixtures } from "./UtteranceToModelDraft.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../contracts/StockContract.types";

const REQUEST = {
  preset: "utterance-to-model-draft",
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
          reveal: { easing: [0, 2, 0.05, 2] },
        },
      },
    },
  },
};

const changedFixture = fixtures.find(({ id }) => {
  return id === "changed";
});
assert.ok(changedFixture);
const MOTION_REQUEST: StockRequest = {
  ...REQUEST,
  input: { ...changedFixture.input, modelLayout: "horizontal" },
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

test("UtteranceToModelDraft refuses curated text inside its rough box", () => {
  _assertCuratedRejection({
    request: REQUEST,
    patch: ROUGH_PATCH,
    frame: 150,
    slotId: "draft.entities.0.label",
    fieldPath: ["draft", "entities", 0, "label"],
    themeField: "sketch.box",
    drawError:
      /draft\.entities\.0\.role: unsupported-geometry \(field copy\.entity\)/u,
  });
});

test("UtteranceToModelDraft preserves Classic paint with rough box geometry", () => {
  _assertClassicDraws({
    request: REQUEST,
    patch: ROUGH_PATCH,
    frame: 150,
    marker: /data-rough-box="2"/u,
  });
});

test("UtteranceToModelDraft rejects the off-sample reveal curve in publication preflight", () => {
  _assertCuratedRejection({
    request: MOTION_REQUEST,
    patch: MOTION_PATCH,
    frame: 63,
    slotId: "draft.entities.1.copy",
    fieldPath: ["sentenceParts", 3, "text"],
    themeField: "motion.reveal.easing",
    drawError:
      /draft\.entities\.\d+\.copy: unsupported-geometry \(field sentenceParts\.\d+\.text\)/u,
  });
});

test("UtteranceToModelDraft retains Classic drawing under the authored reveal curve", () => {
  _assertClassicDraws({
    request: MOTION_REQUEST,
    patch: MOTION_PATCH,
    frame: 63,
    marker: /data-phrase-copy="workshop-entity"/u,
  });
});
