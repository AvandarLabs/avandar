/** Boundary Regrouping Effect seam, circle, clearance, and clamping bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/BoundaryRegroupingEffect/BoundaryRegroupingEffect.schema";

const preset = "boundary-regrouping-effect";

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
            stroke: {
              heavy: "$atomic.strokeWidth.extreme",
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

function _patchHeavySeamTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { wide: 12 },
            multiplier: { wide: 2 },
          },
          semantic: {
            stroke: {
              heavy: "$atomic.strokeWidth.wide",
              scale: "$atomic.multiplier.wide",
            },
          },
        },
      },
    },
  });
}

test("boundary regrouping enforces obstacle-free vertical clearance between rate-unit heading and first zone label", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedPerInput: Input = {
    ...base,
    copy: { ...base.copy, per: "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWg" },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.6,
    weight: 700,
  });
  const passReport = fixtures.report(preset, wrappedPerInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, wrappedPerInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.per", "height-overflow") &&
      _hasIssue(failReport, "groupings.0.zones.0.label", "height-overflow") &&
      _hasIssue(failReport, "groupings.1.zones.0.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedPerInput, tallSource, 18);
  }, /copy\.per|groupings\.0\.zones\.0\.label/);
});

test("boundary regrouping enforces same-theme transitive clearance across blank first-zone labels", () => {
  const base = stockContracts[preset].defaultInput;
  const blankZoneZero: Input = {
    ...base,
    groupings: base.groupings.map((grouping) => {
      return {
        ...grouping,
        zones: grouping.zones.map((zone, index) => {
          return index === 0 ? { ...zone, label: "   " } : zone;
        }),
      };
    }),
  };
  const tallSameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.5,
    weight: 700,
    letterSpacing: 0.25,
  });
  const passingControl: Input = {
    ...blankZoneZero,
    copy: { ...blankZoneZero.copy, per: "per" },
  };
  const collidingInput: Input = {
    ...blankZoneZero,
    copy: {
      ...blankZoneZero.copy,
      per: "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWWg",
    },
  };
  assert.equal(fixtures.report(preset, passingControl, tallSameTheme).ok, true);
  const failReport = fixtures.report(preset, collidingInput, tallSameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.per", "height-overflow") &&
      _hasIssue(failReport, "groupings.0.zones.0.fraction", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("boundary regrouping tightens grouping heading above the peak lifted seam and keeps key inside its badge", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const headingBounds = _getBounds(input, source, "groupings.0.label");
  assert.ok(
    headingBounds.y + headingBounds.height < 121 &&
      headingBounds.y + headingBounds.height > 119,
    `expected lifted seam top near 120, got ${headingBounds.y + headingBounds.height}`,
  );
  const keyBounds = _getBounds(input, source, "groupings.0.zones.0.cellKey");
  assert.ok(
    keyBounds.x >= 61.5 &&
      keyBounds.x + keyBounds.width <= 78.5 &&
      keyBounds.y >= 141.5 &&
      keyBounds.y + keyBounds.height <= 158.5,
    `expected cellKey inside r=8.5 circle, got ${JSON.stringify(keyBounds)}`,
  );
  const heavyHeadingBounds = _getBounds(
    input,
    _patchHeavySeamTheme(),
    "groupings.0.label",
  );
  assert.ok(
    heavyHeadingBounds.y + heavyHeadingBounds.height <
      headingBounds.y + headingBounds.height - 8,
  );
});

test("boundary regrouping clamps extreme post-clearance bounds without emitting invalid-input", () => {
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
  assert.ok(
    report.issues.some((issue) => {
      return issue.reason === "height-overflow";
    }),
    JSON.stringify(report.issues),
  );
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
