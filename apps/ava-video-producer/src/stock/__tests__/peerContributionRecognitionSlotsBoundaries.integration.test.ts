/** Peer Contribution Recognition face, corner, fold, and transitive bounds. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getRecognitionObstacleBoxes } from "../presets/PeerContributionRecognition/getPeerContributionRecognitionTextSlots/getRecognitionObstacleBoxes";
import {
  getPeerRecognitionTimelineFromTheme,
  getRecognitionThemeMetrics,
} from "../presets/PeerContributionRecognition/PeerContributionRecognitionTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PeerContributionRecognition/PeerContributionRecognition.schema";

const preset = "peer-contribution-recognition";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: Input,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("peer contribution recognition admits JetBrains Mono and rejects Inter on the same acknowledgment face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    acknowledgment: {
      ...base.acknowledgment,
      text: "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWW",
    },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.35,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.35,
  });

  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });

  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "acknowledgment.text", "line-overflow") ||
      _hasIssue(interReport, "acknowledgment.text", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /acknowledgment\.text/);
});

function _patchCornerScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { corner: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

test("peer contribution recognition enforces additive spoken corner insets and note dog-ear fold clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const squareSource = _patchCornerScale(0);
  const roundedSource = _patchCornerScale(3);
  const controlReport = fixtures.report(preset, base, squareSource);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const squareAck = _getBounds(base, squareSource, "acknowledgment.text");
  const roundedAck = _getBounds(base, roundedSource, "acknowledgment.text");
  assert.ok(
    roundedAck.x > squareAck.x &&
      roundedAck.x + roundedAck.width < squareAck.x + squareAck.width,
    "scaled spoken corner radius shrinks acknowledgment available width additively",
  );

  const noteLongFirstLine: Input = {
    ...base,
    acknowledgment: {
      text: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
      form: "note",
    },
  };
  const spokenControl: Input = {
    ...noteLongFirstLine,
    acknowledgment: { ...noteLongFirstLine.acknowledgment, form: "spoken" },
  };
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, spokenControl, interSource).ok, true);
  const noteReport = fixtures.report(preset, noteLongFirstLine, interSource);
  assert.equal(noteReport.ok, false);
  assert.ok(
    _hasIssue(noteReport, "acknowledgment.text", "height-overflow") ||
      _hasIssue(noteReport, "acknowledgment.text", "word-overflow"),
    JSON.stringify(noteReport.issues),
  );
});

test("peer contribution recognition enforces transitive clearance across whitespace contribution caption", () => {
  const base = stockContracts[preset].fixtures[3].input;
  const whitespaceCaption: Input = {
    ...base,
    showAuthorshipTab: true,
    people: { contributor: "WWWWWWWWWWWWWWWWWW", colleague: "Jo" },
    contributions: [
      { ...base.contributions[0], label: " " },
      base.contributions[1],
    ],
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 400,
  });
  assert.equal(
    fixtures.report(preset, whitespaceCaption, compactSource).ok,
    true,
  );
  const contribBounds = _getBounds(
    whitespaceCaption,
    compactSource,
    "people.contributor",
  );
  const colleagueBounds = _getBounds(
    whitespaceCaption,
    compactSource,
    "people.colleague",
  );
  const authorBounds = _getBounds(
    whitespaceCaption,
    compactSource,
    "contributions.0.author",
  );
  assert.ok(
    contribBounds.x + contribBounds.width <= 300 &&
      colleagueBounds.x >= 690 &&
      authorBounds.y >= 344.5,
    "transitive clearance binds contributor, author tabs, colleague, and acknowledgment across whitespace caption",
  );
});

function _heavyDefaultStrokeSource(
  lineHeight = 1.5,
  letterSpacing?: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight,
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { max: 12 },
            multiplier: { triple: 3 },
            ...(letterSpacing !== undefined
              ? { letterSpacing: { wide: letterSpacing } }
              : {}),
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.max",
              scale: "$atomic.multiplier.triple",
            },
            ...(letterSpacing !== undefined
              ? {
                  text: {
                    graphic: {
                      data: {
                        family: "$atomic.fontFamily.selected",
                        size: "$fontSizes.3xs",
                        weight: "$atomic.fontWeight.regular",
                        lineHeight: "$lineHeights.selected",
                        letterSpacing: "$atomic.letterSpacing.wide",
                        color: "$color.text",
                      },
                    },
                  },
                }
              : {}),
          },
        },
      },
    },
  });
}

function _getSettledArtifactBoxes(
  input: Input,
  source: VideoThemeSource,
): ReturnType<typeof getRecognitionObstacleBoxes> {
  const resolved = makeResolvedVideoThemeFromSource(source);
  return getRecognitionObstacleBoxes({
    input,
    timeline: getPeerRecognitionTimelineFromTheme(input, resolved),
    metrics: getRecognitionThemeMetrics(resolved),
    isSlotVisible: (pose) => {
      return pose.objectsVisible[0] && pose.objectsVisible[1];
    },
    includeAcknowledgmentBox: false,
  });
}

test("peer contribution recognition bounds drawing triangle miters separately from guide 1px strokes", () => {
  const base = stockContracts[preset].fixtures[3].input;
  const heavySource = _heavyDefaultStrokeSource();
  const guideInput: Input = {
    ...base,
    contributions: [
      { ...base.contributions[0], artifact: "guide" },
      { ...base.contributions[1], artifact: "guide" },
    ],
  };
  const drawingInput: Input = {
    ...base,
    contributions: [
      { ...base.contributions[0], artifact: "drawing" },
      { ...base.contributions[1], artifact: "guide" },
    ],
  };
  assert.equal(fixtures.report(preset, guideInput, heavySource).ok, true);
  assert.equal(fixtures.report(preset, drawingInput, heavySource).ok, true);
  const { defaultHalf } = getRecognitionThemeMetrics(
    makeResolvedVideoThemeFromSource(heavySource),
  );
  const expectedRight =
    300 + 130 + (defaultHalf * (Math.hypot(60, 50) + 60)) / 50;
  assert.ok(
    _getSettledArtifactBoxes(guideInput, heavySource).some((box) => {
      return (
        box.xMin === 322 &&
        box.xMax === 432 &&
        box.yMin === 249.5 &&
        box.yMax === 290.5
      );
    }),
  );
  assert.ok(
    _getSettledArtifactBoxes(drawingInput, heavySource).some((box) => {
      return Math.abs(box.xMax - expectedRight) < 1e-6;
    }),
  );
  const tallSource = _heavyDefaultStrokeSource(2.4, 0.35);
  const wrapped = "WWWWWWW WWWWWWW WWWWWWW WWWW";
  const getSecondCaption = (candidate: Input): StockTextRectangle => {
    return _getBounds(
      {
        ...candidate,
        contributions: [
          candidate.contributions[0],
          { ...candidate.contributions[1], label: wrapped },
        ],
      },
      tallSource,
      "contributions.1.label",
    );
  };
  const guideLabel = getSecondCaption(guideInput);
  const drawingLabel = getSecondCaption(drawingInput);
  assert.ok(
    drawingLabel.x > guideLabel.x + 1.5 &&
      Math.abs(drawingLabel.x - expectedRight) < 1e-6,
  );
});
