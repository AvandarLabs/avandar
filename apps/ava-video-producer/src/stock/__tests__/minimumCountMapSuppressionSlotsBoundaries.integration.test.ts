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

function _patchBodyGlow(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                body: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.2xl",
                  weight: "$atomic.fontWeight.regular",
                  color: "$color.text",
                  glow: "$effect.halo",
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

test("minimum count map suppression enforces obstacle-free text-to-text clearance between copy.before and labels.local", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedBefore: Input = {
    ...base,
    copy: { ...base.copy, before: `${"W".repeat(39)}g` },
  };
  const passingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
  });
  const failingSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.2,
    weight: 700,
  });
  const passReport = fixtures.report(preset, wrappedBefore, passingSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, wrappedBefore, failingSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.before", "height-overflow") &&
      _hasIssue(failReport, "labels.local", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedBefore, failingSource, 150);
  }, /copy\.before|labels\.local/);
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

test("minimum count map suppression guards threshold body glow and keeps threshold inside the map gap", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const slot = fixtures
    .slots(preset, defaultInput, fixtures.theme())
    .find((candidate) => {
      return candidate.slotId === "minimum";
    });
  assert.ok(slot?.availableBounds);
  assert.equal(slot.availableBounds.x, 434.5);
  assert.equal(slot.availableBounds.width, 115);
  const glowReport = fixtures.report(preset, defaultInput, _patchBodyGlow());
  assert.equal(glowReport.ok, false);
  assert.ok(
    glowReport.issues.some((issue) => {
      return (
        issue.slotId === "minimum" &&
        issue.reason === "unsupported-geometry" &&
        issue.field === "text.graphic.body"
      );
    }),
    JSON.stringify(glowReport.issues),
  );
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
