/** Minimum Count Map Suppression clearance, circle, corner, and clamp tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/MinimumCountMapSuppression/MinimumCountMapSuppression.schema";

const preset = "minimum-count-map-suppression";

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _patchValueRole(font: string, weight: number): VideoThemeSource {
  return fixtures.patchTheme({
    font,
    patch: {
      other: {
        video: {
          atomic: {
            fontFamily: { selected: font },
            fontWeight: { selected: weight },
          },
          semantic: {
            text: {
              graphic: {
                value: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.xs",
                  weight: "$atomic.fontWeight.selected",
                  lineHeight: "$lineHeights.selected",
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

function _patchBodyEffect(effect: "textShadow" | "glow"): VideoThemeSource {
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
                body: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.2xl",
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
    lineHeight: 6,
    patch: {
      lineHeights: { selected: "6" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            corner: { scale: "$atomic.multiplier.extreme" },
            stroke: {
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

test("minimum count map suppression enforces symmetric whitespace-peer clearance between copy.context and labels.local", () => {
  const base = stockContracts[preset].defaultInput;
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 6,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passingControl: Input = {
    ...base,
    cells: base.cells.map((cell) => {
      return cell.count === 0 ? { ...cell, count: 6 } : cell;
    }),
    copy: { context: "Short heading", before: " ", after: " " },
    labels: {
      local: "Local",
      public: "Public",
      suppressed: "Sup",
      missing: "NA",
      zero: "Zero",
    },
  };
  const failingCounterpart: Input = {
    ...passingControl,
    copy: {
      ...passingControl.copy,
      context: "WWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW",
    },
  };
  assert.equal(fixtures.report(preset, passingControl, sameTheme).ok, true);
  const failReport = fixtures.report(preset, failingCounterpart, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.context", "height-overflow") &&
      _hasIssue(failReport, "labels.local", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, failingCounterpart, sameTheme, 150);
  }, /copy\.context|labels\.local/);
});

test("minimum count map suppression admits Figtree bold zero inside the zero circle and rejects Inter bold", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const figtreeBold = _patchValueRole("figtreeStudio", 700);
  const interBold = _patchValueRole("inter", 700);
  assert.equal(fixtures.report(preset, defaultInput, figtreeBold).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, figtreeBold, 150);
  });
  const interReport = fixtures.report(preset, defaultInput, interBold);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "cells.2.public.count", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, defaultInput, interBold, 150);
  }, /cells\.2\.public\.count/);
});

test("minimum count map suppression guards threshold body textShadow and glow inside the map gap", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const slot = fixtures
    .slots(preset, defaultInput, fixtures.theme())
    .find((candidate) => {
      return candidate.slotId === "minimum";
    });
  assert.ok(slot?.availableBounds);
  assert.equal(slot.availableBounds.x, 434.5);
  assert.equal(slot.availableBounds.width, 115);
  (["textShadow", "glow"] as const).forEach((effect) => {
    const report = fixtures.report(
      preset,
      defaultInput,
      _patchBodyEffect(effect),
    );
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "minimum" &&
          issue.reason === "unsupported-geometry" &&
          issue.field === "text.graphic.body"
        );
      }),
      `${effect}:${JSON.stringify(report.issues)}`,
    );
  });
});

test("minimum count map suppression clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  const slots = fixtures.slots(preset, denseInput, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );
  const report = fixtures.report(preset, denseInput, extremeSource);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
