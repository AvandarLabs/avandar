/** Catchment Union Gaps roof, miter, clearance, and clamping boundary tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/CatchmentUnionGaps/CatchmentUnionGaps.schema";

const preset = "catchment-union-gaps";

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

test("catchment union rejects two-digit house indices that clip the pitched gable roof", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const figtree = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, denseInput, figtree);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "households.9.index", "word-overflow") &&
      _hasIssue(report, "households.11.index", "word-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, denseInput, figtree, 150);
  }, /households\.(9|11)\.index/);

  const nineHouseholds: Input = {
    ...denseInput,
    households: denseInput.households.slice(0, 9),
  };
  assert.equal(fixtures.report(preset, nineHouseholds, figtree).ok, true);
});

test("catchment union enforces obstacle-free vertical clearance between covered caption and counter", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedCoveredInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      covered: "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWg",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2,
    weight: 700,
  });

  const passReport = fixtures.report(
    preset,
    wrappedCoveredInput,
    compactSource,
  );
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, wrappedCoveredInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.covered", "height-overflow") &&
      _hasIssue(failReport, "summary.coveredCount", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, wrappedCoveredInput, tallSource, 150);
  }, /copy\.covered|summary\.coveredCount/);
});

test("catchment union applies SVG miter bounds on sharp footprint vertices and clears gap outline", () => {
  const base = stockContracts[preset].defaultInput;
  const sharpInput: Input = {
    ...base,
    catchments: [
      {
        id: "sharp",
        label: "Sharp footprint apex",
        polygon: [
          [10, 0],
          [20, 60],
          [0, 60],
        ],
      },
    ],
  };
  const heavyStroke = fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { heavy: 4 } },
          semantic: { stroke: { scale: "$atomic.multiplier.heavy" } },
        },
      },
    },
  });
  const labelBounds = _getBounds(sharpInput, heavyStroke, "catchments.0.label");
  assert.ok(
    labelBounds.y + labelBounds.height < 150,
    `expected sharp miter above map top 150, got ${labelBounds.y + labelBounds.height}`,
  );

  const uncoveredLabelBounds = _getBounds(
    base,
    fixtures.theme("figtreeStudio"),
    "households.3.label",
  );
  assert.ok(
    Math.abs(uncoveredLabelBounds.x - 650.5) < 1e-6,
    `expected uncovered household label right of gap outline 650.5, got ${uncoveredLabelBounds.x}`,
  );
});

test("catchment union clamps extreme post-clearance bounds without emitting invalid-input", () => {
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
