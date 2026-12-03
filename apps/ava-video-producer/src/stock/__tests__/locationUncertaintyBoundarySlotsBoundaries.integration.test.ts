/** Location Uncertainty Boundary face, lift, focused-row, and text bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/LocationUncertaintyBoundary/LocationUncertaintyBoundary.schema";

const preset = "location-uncertainty-boundary";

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
  input: Readonly<Input>,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _patchStrokeAndCorner(
  strokeScale: number,
  cornerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: {
              selectedStroke: strokeScale,
              selectedCorner: cornerScale,
            },
          },
          semantic: {
            stroke: { scale: "$atomic.multiplier.selectedStroke" },
            corner: { scale: "$atomic.multiplier.selectedCorner" },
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
              outline: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            corner: { scale: "$atomic.multiplier.extreme" },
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

test("location uncertainty boundary admits JetBrains Mono and rejects Inter on map top overflow", () => {
  const base = stockContracts[preset].defaultInput;
  const nominal = `${"W".repeat(10)} ${"W".repeat(10)} ${"W".repeat(9)} ${"W".repeat(8)}`;
  const boundaryInput: Input = {
    ...base,
    copy: { ...base.copy, nominal },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.65,
    weight: 700,
    letterSpacing: 0.25,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.65,
    weight: 700,
    letterSpacing: 0.25,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "copy.nominal", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /copy\.nominal/);
});

test("location uncertainty boundary shifts moving district bounds by -deltaY and insets focused row", () => {
  const base = stockContracts[preset].defaultInput;
  const twoLineWest = `${"W".repeat(12)} ${"W".repeat(11)}`;
  const sharedLiftInput: Input = {
    ...base,
    focusedLocationId: "b",
    districts: [
      { ...base.districts[0], label: twoLineWest },
      base.districts[1],
    ],
  };
  const relativeLiftInput: Input = {
    ...sharedLiftInput,
    focusedLocationId: "c",
  };
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.7,
    weight: 700,
    letterSpacing: 0.35,
  });
  assert.equal(fixtures.report(preset, sharedLiftInput, source).ok, true);
  const liftReport = fixtures.report(preset, relativeLiftInput, source);
  assert.equal(liftReport.ok, false);
  assert.ok(
    _hasIssue(liftReport, "districts.0.label", "height-overflow") &&
      _hasIssue(liftReport, "districts.1.label", "height-overflow"),
    JSON.stringify(liftReport.issues),
  );
  const baseFocused = _getBounds(
    base,
    _patchStrokeAndCorner(1, 1),
    "assignments.1.rowIndex",
  );
  const heavyFocused = _getBounds(
    base,
    _patchStrokeAndCorner(3, 3),
    "assignments.1.rowIndex",
  );
  assert.ok(
    heavyFocused.x > baseFocused.x && heavyFocused.y > baseFocused.y,
    `expected focused interior tightening, got ${JSON.stringify({ baseFocused, heavyFocused })}`,
  );
});

test("location uncertainty boundary enforces symmetric obstacle-free clearance between definite copy and count", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      definite: `${"W".repeat(10)} ${"W".repeat(10)} ${"W".repeat(9)} ${"W".repeat(8)}`,
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.25,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
    letterSpacing: 0.25,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "copy.definite", "height-overflow") &&
      _hasIssue(tallReport, "summary.definite", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /copy\.definite|summary\.definite/);
});

test("location uncertainty boundary clears across a whitespace district label on the same theme", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.6,
    weight: 700,
    letterSpacing: 0.35,
  });
  const passingControl: Input = {
    ...base,
    focusedLocationId: "a",
    districts: [{ ...base.districts[0], label: " " }, base.districts[1]],
    copy: { ...base.copy, possible: "Possible" },
  };
  const failingPeer: Input = {
    ...passingControl,
    copy: {
      ...passingControl.copy,
      possible: `${"W".repeat(13)} ${"W".repeat(13)} ${"W".repeat(12)}`,
    },
  };
  assert.equal(fixtures.report(preset, passingControl, source).ok, true);
  const failed = fixtures.report(preset, failingPeer, source);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "copy.possible", "height-overflow") &&
      _hasIssue(failed, "districts.1.label", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("location uncertainty boundary clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, dense].forEach((input) => {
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
