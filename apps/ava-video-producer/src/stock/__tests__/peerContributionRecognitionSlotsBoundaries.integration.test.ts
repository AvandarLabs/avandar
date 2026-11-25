/** Peer Contribution Recognition face, corner, fold, and clearance bounds. */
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
  const faceTheme = (font: string): VideoThemeSource => {
    return fixtures.patchDataText({
      font,
      lineHeight: 1.5,
      weight: 700,
      letterSpacing: 0.35,
    });
  };
  const monoSource = faceTheme("jetbrainsMono");
  const interSource = faceTheme("inter");
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "acknowledgment.text", "line-overflow") ||
      _hasIssue(interReport, "acknowledgment.text", "height-overflow"),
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
  assert.equal(fixtures.report(preset, base, squareSource).ok, true);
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
  );
});

test("peer contribution recognition enforces lower-row horizontal and contributor-to-example vertical clearance", () => {
  const base = stockContracts[preset].fixtures[3].input;
  const lowerRowInput: Input = {
    ...base,
    showAuthorshipTab: true,
    people: { contributor: "WWWW WWWW WWWW WWW", colleague: "Jo" },
  };
  const textTheme = (lineHeight: number): VideoThemeSource => {
    return fixtures.patchDataText({
      font: "inter",
      lineHeight,
      weight: 700,
      letterSpacing: 0.4,
    });
  };
  const compactSource = textTheme(1.4);
  const tallSource = textTheme(2.4);
  const controlReport = fixtures.report(preset, lowerRowInput, compactSource);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const contrib = _getBounds(
    lowerRowInput,
    compactSource,
    "people.contributor",
  );
  const colleague = _getBounds(
    lowerRowInput,
    compactSource,
    "people.colleague",
  );
  const example = _getBounds(lowerRowInput, compactSource, "exampleLabel");
  assert.ok(
    contrib.x + contrib.width <= 300 &&
      colleague.x > 520 &&
      contrib.y + contrib.height < 555 &&
      example.y > 500,
    "lower-row horizontal and obstacle-free contributor-to-example vertical clearance tighten bounds",
  );
  const tallReport = fixtures.report(preset, lowerRowInput, tallSource);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "people.contributor", "height-overflow") &&
      _hasIssue(tallReport, "exampleLabel", "height-overflow"),
  );
  assert.throws(() => {
    return fixtures.render(preset, lowerRowInput, tallSource, 150);
  }, /people\.contributor|exampleLabel/);
});

function _heavyDefaultStrokeSource(
  lineHeight = 1.5,
  letterSpacing?: number,
): VideoThemeSource {
  const dataText =
    letterSpacing !== undefined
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
      : {};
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
            ...dataText,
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
  const makeArtifacts = (
    first: Input["contributions"][number]["artifact"],
  ): Input => {
    return {
      ...base,
      contributions: [
        { ...base.contributions[0], artifact: first },
        { ...base.contributions[1], artifact: "guide" },
      ],
    };
  };
  const guideInput = makeArtifacts("guide");
  const drawingInput = makeArtifacts("drawing");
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
  const getSecondCaption = (candidate: Input): StockTextRectangle => {
    return _getBounds(
      {
        ...candidate,
        contributions: [
          candidate.contributions[0],
          {
            ...candidate.contributions[1],
            label: "WWWWWWW WWWWWWW WWWWWWW WWWW",
          },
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
