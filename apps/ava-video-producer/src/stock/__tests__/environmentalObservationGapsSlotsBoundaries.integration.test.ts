/** Environmental Observation Gaps face, unfold, globe, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/EnvironmentalObservationGaps/EnvironmentalObservationGaps.schema";

const preset = "environmental-observation-gaps";

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    decision: { actorLabel: "area crew", actionLabel: "scan area" },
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

test("environmental observation gaps admits JetBrains Mono and rejects Inter on the same cell-label boundary", () => {
  const clear = _createClearInput();
  const boundaryInput: Input = {
    ...clear,
    copy: { ...clear.copy, disclaimer: "Fictional" },
    cells: [
      { ...clear.cells[0], label: "W".repeat(16) },
      ...clear.cells.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 3.2,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.2,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "cells.0.label", "height-overflow") &&
      _hasIssue(interReport, "cells.0.value", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /cells\.0\./);
});

test("environmental observation gaps detects unfolding-tile overlap on decision labels and globe context bounds", () => {
  const source = fixtures.theme("figtreeStudio");
  const clear = _createClearInput();
  assert.equal(fixtures.report(preset, clear, source).ok, true);

  const defaultReport = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    source,
  );
  assert.equal(defaultReport.ok, false);
  assert.ok(
    _hasIssue(defaultReport, "decision.actorLabel", "height-overflow") &&
      _hasIssue(defaultReport, "decision.actionLabel", "height-overflow"),
    JSON.stringify(defaultReport.issues),
  );

  const globeBounds = _getBounds(clear, source, "copy.disclaimer");
  const tileOnlyBounds = _getBounds(
    { ...clear, context: "schematic-tile" },
    source,
    "copy.disclaimer",
  );
  assert.ok(
    Math.abs(globeBounds.y - 240.5) < 1e-6 && tileOnlyBounds.y < 40,
    `expected globe bottom 240.5 vs schematic top < 40, got ${globeBounds.y} vs ${tileOnlyBounds.y}`,
  );
});

test("environmental observation gaps enforces obstacle-free vertical clearance between observed copy and value", () => {
  const clear = _createClearInput();
  const stackedInput: Input = {
    ...clear,
    copy: {
      ...clear.copy,
      disclaimer: "Fictional",
      observed: `${"W".repeat(17)} ${"W".repeat(16)}`,
    },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.1,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.5,
    weight: 700,
    letterSpacing: 0.1,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "copy.observed", "height-overflow") &&
      _hasIssue(tallReport, "coverage.observedValue", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /copy\.observed|coverage\.observedValue/);
});

test("environmental observation gaps clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  [_createClearInput(), stockContracts[preset].fixtures[1].input].forEach(
    (input) => {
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
        report.issues.filter((issue) => {
          return issue.reason === "invalid-input";
        }),
        [],
      );
    },
  );
});
