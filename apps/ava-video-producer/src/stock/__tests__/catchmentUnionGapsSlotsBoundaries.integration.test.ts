/** Catchment Union Gaps roof, miter, clearance, and clamping boundary tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { getCatchmentPolygonStrokeBoxes } from "../presets/CatchmentUnionGaps/getCatchmentUnionTextSlots/getCatchmentPolygonStrokeBoxes";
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

test("catchment union rejects two-digit house indices in isolation when earlier slots pass", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const figtree = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, denseInput, figtree);
  assert.equal(report.ok, false);
  const failedIds = new Set(
    report.issues.map((issue) => {
      return issue.slotId;
    }),
  );
  assert.deepEqual(
    [...failedIds].sort(),
    ["households.11.index", "households.9.index"],
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, denseInput, figtree, 150);
  }, /households\.9\.index/);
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
    copy: { ...base.copy, covered: "WWWWWWWWWWWW WWWWWWWWWWWW WWWWWWWWWWWg" },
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

function _minY(boxes: ReadonlyArray<{ yMin: number }>): number {
  return Math.min(
    ...boxes.map((box) => {
      return box.yMin;
    }),
  );
}

function _withCatchmentLabels(input: Input, label3?: string): Input {
  const dense = stockContracts[preset].fixtures[2].input;
  return {
    ...input,
    catchments: dense.catchments.map((catchment, index) => {
      return {
        ...catchment,
        label: index === 3 && label3 ? label3 : `C${index}`,
      };
    }),
  };
}

test("catchment union enforces same-theme transitive clearance across blank first household labels", () => {
  const base = stockContracts[preset].defaultInput;
  const control = _withCatchmentLabels({
    ...base,
    households: base.households.map((home, index) => {
      return index === 0 ? { ...home, label: "   " } : home;
    }),
  });
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.5,
    weight: 700,
    letterSpacing: 0.2,
  });
  const colliding = _withCatchmentLabels(
    control,
    "WWWWWWWW WWWWWWWW WWWWWWWWWg",
  );
  assert.equal(fixtures.report(preset, control, sameTheme).ok, true);
  const failReport = fixtures.report(preset, colliding, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "catchments.3.label", "height-overflow") &&
      _hasIssue(failReport, "households.1.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("catchment union enforces same-theme transitive clearance to copy.total across blank roster", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const control = _withCatchmentLabels({
    ...dense,
    households: dense.households.slice(0, 9).map((home) => {
      return { ...home, label: "" };
    }),
    copy: {
      ...dense.copy,
      context: "Ctx",
      households: "",
      covered: "Cov",
      uncovered: "Uncov",
      total: "Total",
      overlap: "Ovlp",
    },
  });
  const tallTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 16,
    weight: 700,
    letterSpacing: 0.4,
  });
  const colliding = _withCatchmentLabels(
    control,
    "WWWWWWWW WWWWWWWW WWWWWWWWWg",
  );
  assert.equal(
    fixtures.report(preset, control, tallTheme).ok,
    true,
    JSON.stringify(fixtures.report(preset, control, tallTheme).issues),
  );
  const failReport = fixtures.report(preset, colliding, tallTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "catchments.3.label", "height-overflow") &&
      _hasIssue(failReport, "copy.total", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("catchment union clears summary counters against the map panel when captions are blank", () => {
  const base = stockContracts[preset].defaultInput;
  const blankSummary: Input = {
    ...base,
    copy: {
      ...base.copy,
      households: "",
      covered: "",
      uncovered: "",
      total: "",
    },
  };
  const uncoveredBounds = _getBounds(
    blankSummary,
    fixtures.theme("figtreeStudio"),
    "summary.uncoveredCount",
  );
  assert.ok(Math.abs(uncoveredBounds.y - 450) < 1e-6);
});

test("catchment union computes 4-vertex SVG miter quads and 3-vertex bevel fallbacks", () => {
  const minMiterY = _minY(
    getCatchmentPolygonStrokeBoxes(
      [
        [50, 0],
        [60, 40],
        [40, 40],
      ],
      2.1,
    ),
  );
  assert.ok(minMiterY < 155, `expected miter tip above 155, got ${minMiterY}`);
  const minBevelY = _minY(
    getCatchmentPolygonStrokeBoxes(
      [
        [50, 0],
        [52, 80],
        [48, 80],
      ],
      2.1,
    ),
  );
  assert.ok(
    minBevelY > 157 && minBevelY <= 160,
    `expected bevel fallback clamped near apex 160, got ${minBevelY}`,
  );
});

test("catchment union clears uncovered gap outlines including the 12th protruding roster box", () => {
  const base = stockContracts[preset].defaultInput;
  const uncoveredLabelBounds = _getBounds(
    base,
    fixtures.theme("figtreeStudio"),
    "households.3.label",
  );
  assert.ok(
    Math.abs(uncoveredLabelBounds.x - 650.5) < 1e-6,
    `expected uncovered household label right of gap outline 650.5, got ${uncoveredLabelBounds.x}`,
  );
  const dense = stockContracts[preset].fixtures[2].input;
  const denseUncovered: Input = {
    ...dense,
    copy: {
      ...dense.copy,
      households: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
    },
    households: dense.households.map((home, index) => {
      return index === 11 ? { ...home, x: 92, y: 90 } : home;
    }),
  };
  const wideTheme = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    letterSpacing: 0.4,
  });
  const measureBounds = _getBounds(
    denseUncovered,
    wideTheme,
    "copy.households",
  );
  assert.ok(
    Math.abs(measureBounds.y - 453.5) < 1e-6,
    `expected 12th uncovered gap outline at 453.5, got ${measureBounds.y}`,
  );
});
