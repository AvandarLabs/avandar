import assert from "node:assert/strict";
import test from "node:test";
/** Uncertainty Unfold face, clearance, blade collision, and stroke bounds. */
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/UncertaintyUnfold/UncertaintyUnfold.schema";

const preset = "uncertainty-unfold";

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

function _patchStrokeScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { stroke: { scale: "$atomic.multiplier.selected" } },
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

test("uncertainty unfold admits JetBrains Mono and rejects Inter on the interval-label face boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    interval: { ...base.interval, label: `${"W".repeat(58)}g` },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2,
    weight: 700,
    letterSpacing: 0.4,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2,
    weight: 700,
    letterSpacing: 0.4,
  });

  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });

  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "interval.label", "height-overflow") &&
      _hasIssue(interReport, "interpretation", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /interval\.label|interpretation/);
});

test("uncertainty unfold rejects a reference blade placed over the axis minimum label", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("inter");
  const collidingInput: Input = {
    ...base,
    reference: { value: base.axis.min, label: "At axis minimum" },
  };
  const clearInput: Input = {
    ...base,
    reference: { value: 5, label: "Mid-axis reference" },
  };

  assert.equal(fixtures.report(preset, clearInput, source).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, clearInput, source, 150);
  });

  const failReport = fixtures.report(preset, collidingInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "axis.min", "word-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, source, 150);
  }, /axis\.min/);
});

test("uncertainty unfold tightens axis minimum clearance against the scaled reference blade stroke", () => {
  const base = stockContracts[preset].defaultInput;
  const nearLeftInput: Input = {
    ...base,
    reference: { value: 1, label: "Near left" },
  };
  const baseSource = _patchStrokeScale(1);
  const heavySource = _patchStrokeScale(3);

  assert.equal(fixtures.report(preset, nearLeftInput, baseSource).ok, true);
  assert.equal(fixtures.report(preset, nearLeftInput, heavySource).ok, true);
  const minBase = _getBounds(nearLeftInput, baseSource, "axis.min");
  const minHeavy = _getBounds(nearLeftInput, heavySource, "axis.min");
  assert.ok(
    Math.abs(minBase.x + minBase.width - 174.5) < 1e-6 &&
      Math.abs(minHeavy.x + minHeavy.width - 171.5) < 1e-6,
    `expected scaled blade left edge 174.5 -> 171.5, got ${minBase.x + minBase.width} -> ${minHeavy.x + minHeavy.width}`,
  );
});

test("uncertainty unfold clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const minReferenceInput: Input = {
    ...dense,
    reference: { value: dense.axis.min, label: "Reference at axis minimum" },
  };
  const extremeSource = _patchExtremeOverflowTheme();

  [dense, minReferenceInput].forEach((input) => {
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
    assert.ok(
      _hasIssue(report, "reference.label", "height-overflow") &&
        _hasIssue(report, "interpretation", "height-overflow"),
      JSON.stringify(report.issues),
    );
    assert.deepEqual(
      report.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});
