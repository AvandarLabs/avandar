/** Habitat Corridor Reconnection face, crossing, stroke, and text bounds. */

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
import type { Input } from "../presets/HabitatCorridorReconnection/HabitatCorridorReconnection.schema";

const preset = "habitat-corridor-reconnection";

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

function _patchCrossingStrokeScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.25 },
            multiplier: { selected: scale },
          },
          semantic: {
            stroke: { scale: "$atomic.multiplier.selected" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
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

test("habitat corridor reconnection admits JetBrains Mono and rejects Inter on the patch ellipse boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    patches: [
      { ...base.patches[0], label: "WWWWWWWW WWWWWWW WWWWWWW" },
      base.patches[1],
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 1.65,
    weight: 700,
    letterSpacing: 0.3,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.65,
    weight: 700,
    letterSpacing: 0.3,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "patches.0.label", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /patches\.0\.label/);
});

test("habitat corridor reconnection tightens crossing bounds against road top and foreground clearance stroke", () => {
  const base = stockContracts[preset].defaultInput;
  const wideCrossing: Input = {
    ...base,
    copy: { ...base.copy, crossing: "Designed elevated crossing" },
  };
  const unitSource = _patchCrossingStrokeScale(1);
  const heavySource = _patchCrossingStrokeScale(1.6);
  const unitBounds = _getBounds(wideCrossing, unitSource, "copy.crossing");
  const heavyBounds = _getBounds(wideCrossing, heavySource, "copy.crossing");
  assert.ok(
    Math.abs(unitBounds.y + unitBounds.height - 225) < 1e-6 &&
      Math.abs(heavyBounds.y + heavyBounds.height - 221.2) < 1e-6,
    `expected 225 -> 221.2, got ${unitBounds.y + unitBounds.height} -> ${heavyBounds.y + heavyBounds.height}`,
  );
  assert.equal(fixtures.report(preset, wideCrossing, unitSource).ok, true);
  const heavyReport = fixtures.report(preset, wideCrossing, heavySource);
  assert.equal(heavyReport.ok, false);
  assert.ok(
    _hasIssue(heavyReport, "copy.crossing", "height-overflow"),
    JSON.stringify(heavyReport.issues),
  );
});

test("habitat corridor reconnection enforces symmetric obstacle-free clearance between habitat label and value", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    copy: { ...base.copy, habitat: "WWWWWWWWW WWWWWWWWW WWWWWWWW" },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.3,
    weight: 700,
    letterSpacing: 0.35,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.65,
    weight: 700,
    letterSpacing: 0.35,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "copy.habitat", "height-overflow") &&
      _hasIssue(tallReport, "landBalance.habitat", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /copy\.habitat|landBalance\.habitat/);
});

test("habitat corridor reconnection clears across a whitespace traversal peer on the same theme", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.1,
    weight: 700,
    letterSpacing: 0.25,
  });
  const passingControl: Input = {
    ...base,
    showLandBalance: false,
    showIllustrativeTraversal: true,
    copy: {
      ...base.copy,
      traversal: " ",
      barrier: "WWWWWWWWWW WWWWWWWWWW",
    },
  };
  const failingPeer: Input = {
    ...passingControl,
    copy: {
      ...passingControl.copy,
      barrier: "WWWWWWWWW WWWWWWWWW WWWWWWWW",
    },
  };
  assert.equal(fixtures.report(preset, passingControl, source).ok, true);
  const failed = fixtures.report(preset, failingPeer, source);
  assert.equal(failed.ok, false);
  assert.ok(
    _hasIssue(failed, "copy.barrier", "height-overflow") &&
      _hasIssue(failed, "copy.areaUnit", "height-overflow"),
    JSON.stringify(failed.issues),
  );
});

test("habitat corridor reconnection clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const changed = stockContracts[preset].fixtures[3].input;
  const extremeSource = _patchExtremeOverflowTheme();
  [stockContracts[preset].defaultInput, changed].forEach((input) => {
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
