/** Environmental Observation Gaps face, unfold, globe, and clearance bounds. */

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
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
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

function _patchDataTextEffect(effect: "textShadow" | "glow"): VideoThemeSource {
  const atomic =
    effect === "textShadow"
      ? {
          textShadow: { soft: { offsetX: 0, offsetY: 2, blur: 4, alpha: 0.5 } },
        }
      : { glow: { soft: { blur: 4, spread: 2, opacity: 0.5 } } };
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic,
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.text",
                  ...(effect === "textShadow"
                    ? { textShadow: "$atomic.textShadow.soft" }
                    : { glow: "$atomic.glow.soft" }),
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

test("environmental observation gaps enforces same-theme transitive clearance across empty caption peers", () => {
  const clear = _createClearInput();
  const theme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.5,
    weight: 700,
    letterSpacing: 0.1,
  });
  const controlInput: Input = {
    ...clear,
    copy: {
      ...clear.copy,
      disclaimer: "Fictional",
      fieldCheck: "",
      pointSupport: "Point check",
    },
  };
  const collidingInput: Input = {
    ...controlInput,
    copy: {
      ...controlInput.copy,
      disclaimer: `${"W".repeat(12)} ${"W".repeat(12)} ${"W".repeat(12)} ${"W".repeat(9)}`,
    },
  };
  assert.equal(fixtures.report(preset, controlInput, theme).ok, true);
  const failReport = fixtures.report(preset, collidingInput, theme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.disclaimer", "height-overflow") &&
      _hasIssue(failReport, "copy.pointSupport", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, theme, 150);
  }, /copy\.disclaimer|copy\.pointSupport/);
});

test("environmental observation gaps rejects data textShadow and glow on filtered Text slots", () => {
  const clear = _createClearInput();
  (["textShadow", "glow"] as const).forEach((effect) => {
    const source = _patchDataTextEffect(effect);
    const report = fixtures.report(preset, clear, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasIssue(
        report,
        "fieldChecks.0.number",
        "unsupported-geometry",
        "text.graphic.data",
      ) &&
        _hasIssue(
          report,
          "fieldChecks.0.badge",
          "unsupported-geometry",
          "text.graphic.data",
        ),
      `${effect}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, clear, source, 150);
    }, /fieldChecks\.0\./);
  });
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
        report.issues.filter(propEq("reason", "invalid-input")),
        [],
      );
    },
  );
});
