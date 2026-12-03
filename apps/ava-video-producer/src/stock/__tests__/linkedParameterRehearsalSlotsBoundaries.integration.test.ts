/** Linked Parameter Rehearsal face, coupling, ruler, and marker bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getRehearsalStateFromInputAndFrame } from "../presets/LinkedParameterRehearsal/getRehearsalStateFromInputAndFrame";
import { getRehearsalTimelineFromTheme } from "../presets/LinkedParameterRehearsal/LinkedParameterRehearsalTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/LinkedParameterRehearsal/LinkedParameterRehearsal.schema";

const preset = "linked-parameter-rehearsal";

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    outputs: [base.outputs[2], base.outputs[0], base.outputs[1]],
  };
}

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

function _patchRulerStroke(
  defaultWidth: number,
  scale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { selectedDefault: defaultWidth },
            multiplier: { selected: scale },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.selectedDefault",
              scale: "$atomic.multiplier.selected",
            },
          },
        },
      },
    },
  });
}

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("linked parameter rehearsal admits JetBrains Mono and rejects Inter on the same coupling-cleared rule boundary", () => {
  const base = _createClearInput();
  const boundaryInput: Input = {
    ...base,
    source: { ...base.source, label: "W".repeat(28) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.5,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "outputs.0.rule", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /outputs\.0\.rule/);
});

test("linked parameter rehearsal detects horizontal coupling overlap on source.min when output 0 is coupled", () => {
  const source = fixtures.theme("figtreeStudio");
  const coupledFirst = stockContracts[preset].defaultInput;
  const independentFirst = _createClearInput();
  const failReport = fixtures.report(preset, coupledFirst, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "source.min", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.equal(fixtures.report(preset, independentFirst, source).ok, true);
});

test("linked parameter rehearsal tightens bounds against baseline markers and scaled ruler strokes", () => {
  const base = _createClearInput();
  const minBaseline: Input = {
    ...base,
    source: { ...base.source, baseline: base.source.min },
  };
  const withoutMarkers: Input = { ...minBaseline, showBaselineMarkers: false };
  const baseSource = _patchRulerStroke(2, 1);
  const heavySource = _patchRulerStroke(12, 2);
  const minBase = _getBounds(withoutMarkers, baseSource, "outputs.0.min");
  const minHeavy = _getBounds(withoutMarkers, heavySource, "outputs.0.min");
  assert.ok(
    minHeavy.y > minBase.y && Math.abs(minHeavy.y - 264) < 1e-6,
    `expected heavy ruler track bottom 264, got ${minHeavy.y}`,
  );
  const sourceMinWith = _getBounds(minBaseline, baseSource, "source.min");
  const sourceMinWithout = _getBounds(withoutMarkers, baseSource, "source.min");
  assert.ok(
    sourceMinWith.y > sourceMinWithout.y &&
      Math.abs(sourceMinWith.y - 180.5) < 1e-6 &&
      Math.abs(sourceMinWithout.y - 177) < 1e-6,
    `expected baseline marker bottom 180.5 vs tick bottom 177, got ${sourceMinWith.y} vs ${sourceMinWithout.y}`,
  );
});

test("linked parameter rehearsal enforces symmetric vertical clearance between unit and animated value", () => {
  const base = _createClearInput();
  const stackedInput: Input = {
    ...base,
    outputs: [
      { ...base.outputs[0], unit: "WWWWWWWWWW WWWWW" },
      ...base.outputs.slice(1),
    ],
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "outputs.0.unit", "height-overflow") &&
      _hasIssue(tallReport, "outputs.0.value", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
});

test("linked parameter rehearsal clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [dense, _createClearInput()].forEach((input) => {
    const slots = fixtures.slots(preset, input, extremeSource);
    assert.ok(
      slots.every((slot) => {
        return (
          slot.availableBounds === undefined ||
          (slot.availableBounds.width >= 0.01 &&
            slot.availableBounds.height >= 0.01)
        );
      }),
    );
    const report = fixtures.report(preset, input, extremeSource);
    assert.equal(report.ok, false);
    assert.deepEqual(
      report.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});

function _patchSnappySource(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 4.5,
    patch: {
      lineHeights: { selected: "4.5" },
      other: {
        video: {
          atomic: { letterSpacing: { selected: 0.118 } },
          semantic: {
            motion: { easingProfile: "snappy" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("linked parameter rehearsal matches live Bezier values bit-for-bit and catches snappy frame-134 overflow", () => {
  const base = stockContracts[preset].defaultInput;
  const snappyInput: Input = {
    ...base,
    source: { label: "S", baseline: 2, trial: 4, min: 0, max: 5, unit: "u" },
    outputs: [base.outputs[2], base.outputs[0]],
    showRules: false,
    showBaselineMarkers: false,
  };
  const snappySource = _patchSnappySource();
  const resolved = makeResolvedVideoThemeFromSource(snappySource);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  getRehearsalTimelineFromTheme(snappyInput, resolved).forEach((pose) => {
    const live = getRehearsalStateFromInputAndFrame({
      frame: pose.frame,
      input: snappyInput,
      motion,
    });
    assert.equal(pose.sourceValue, live.value, `frame ${pose.frame}`);
  });
  const report = fixtures.report(preset, snappyInput, snappySource);
  assert.equal(report.ok, false);
  assert.ok(_hasIssue(report, "source.value", "height-overflow"));
  assert.throws(() => {
    return fixtures.render(preset, snappyInput, snappySource, 134);
  }, /source\.value/);
});
