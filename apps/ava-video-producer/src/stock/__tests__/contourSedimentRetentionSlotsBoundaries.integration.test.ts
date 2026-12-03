/** Contour Sediment Retention face, steward, slope, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ContourSedimentRetention/ContourSedimentRetention.schema";

const preset = "contour-sediment-retention";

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

test("contour sediment retention admits JetBrains Mono and rejects Inter on the same mobilized-label boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    copy: { ...base.copy, mobilized: "W".repeat(22) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 3.8,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.8,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "copy.mobilized", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /copy\.mobilized/);
});

test("contour sediment retention clips diagonal slope and boundary bounds without AABB false clipping", () => {
  const base = stockContracts[preset].defaultInput;
  const mobilizedBase = _getBounds(
    base,
    _patchStrokeScale(1),
    "copy.mobilized",
  );
  const mobilizedHeavy = _getBounds(
    base,
    _patchStrokeScale(3),
    "copy.mobilized",
  );
  assert.ok(
    mobilizedHeavy.y > mobilizedBase.y &&
      Math.abs(mobilizedHeavy.y - 418) < 1e-6,
    `expected heavy slope bottom 418, got ${mobilizedHeavy.y}`,
  );
  const boundaryBox = _getBounds(base, _patchStrokeScale(1), "copy.boundary");
  assert.ok(
    boundaryBox.x < 500,
    `expected exact diagonal slope clearance x < 500, got ${boundaryBox.x}`,
  );
});

test("contour sediment retention detects actorLabel collision with steward and slope", () => {
  const base = stockContracts[preset].defaultInput;
  const twoLineActor: Input = {
    ...base,
    decision: {
      ...base.decision,
      actorLabel: `${"W".repeat(16)} ${"W".repeat(15)}`,
    },
  };
  const clearSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.2,
  });
  const collisionSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.3,
    weight: 700,
    letterSpacing: 0.2,
  });
  assert.equal(fixtures.report(preset, twoLineActor, clearSource).ok, true);
  const collisionReport = fixtures.report(
    preset,
    twoLineActor,
    collisionSource,
  );
  assert.equal(collisionReport.ok, false);
  assert.ok(
    _hasIssue(collisionReport, "decision.actorLabel", "height-overflow"),
    JSON.stringify(collisionReport.issues),
  );
});

test("contour sediment retention enforces same-theme transitive clearance across whitespace peers", () => {
  const base = stockContracts[preset].defaultInput;
  const theme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 9.0,
    weight: 700,
    letterSpacing: 0.4,
  });
  const controlInput: Input = {
    ...base,
    boundary: { ...base.boundary, periodLabel: "Period" },
    decision: { ...base.decision, actionLabel: " " },
  };
  const collidingInput: Input = {
    ...controlInput,
    boundary: {
      ...base.boundary,
      periodLabel: `${"W".repeat(13)} ${"W".repeat(13)} ${"W".repeat(13)}`,
    },
  };
  assert.equal(fixtures.report(preset, controlInput, theme).ok, true);
  const failReport = fixtures.report(preset, collidingInput, theme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "boundary.periodLabel", "height-overflow") &&
      _hasIssue(failReport, "copy.boundary", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, theme, 150);
  }, /boundary\.periodLabel|copy\.boundary/);
});

test("contour sediment retention clamps extreme post-clearance bounds without emitting invalid-input", () => {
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
