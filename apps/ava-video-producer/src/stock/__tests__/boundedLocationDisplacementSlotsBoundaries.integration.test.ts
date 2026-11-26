/** Bounded Location Displacement clearance, map bounds, and clamping tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/BoundedLocationDisplacement/BoundedLocationDisplacement.schema";

const preset = "bounded-location-displacement";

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
              hairline: "$atomic.strokeWidth.extreme",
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

function _createThreeLocations(firstLabel: string, secondLabel: string): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    locations: [
      { ...base.locations[0], label: firstLabel },
      { ...base.locations[1], label: secondLabel },
      { id: "c", label: "Location C", x: 50, y: 20, offsetX: 2, offsetY: 2 },
    ],
  };
}

test("bounded location enforces obstacle-free vertical clearance between stacked approximate labels", () => {
  const stackedInput = _createThreeLocations(
    "Location A",
    "WWWWWW WWWWWW WWWWWg",
  );
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.25,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.25,
  });
  const passReport = fixtures.report(preset, stackedInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, stackedInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "locations.1.label", "height-overflow") &&
      _hasIssue(failReport, "locations.2.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tallSource, 150);
  }, /locations\.[12]\.label/);
});

test("bounded location enforces same-theme transitive clearance across blank middle approximate labels", () => {
  const sameTheme = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.2,
    weight: 700,
    letterSpacing: 0.25,
  });
  const passingControl = _createThreeLocations("Short", "   ");
  const collidingInput = _createThreeLocations("WWWWWW WWWWWW WWWWWg", "   ");
  assert.equal(
    fixtures.report(preset, passingControl, sameTheme).ok,
    true,
    JSON.stringify(fixtures.report(preset, passingControl, sameTheme).issues),
  );
  const failReport = fixtures.report(preset, collidingInput, sameTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "locations.0.label", "height-overflow") &&
      _hasIssue(failReport, "locations.2.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
});

test("bounded location enforces map frame bounds and public badge circle interior", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const beforeBounds = _getBounds(input, source, "copy.before");
  assert.ok(
    Math.abs(beforeBounds.y + beforeBounds.height - 173.5) < 1e-6,
    `expected copy.before bounded above local map 173.5, got ${beforeBounds.y + beforeBounds.height}`,
  );
  const boundBounds = _getBounds(input, source, "labels.bound");
  assert.ok(
    Math.abs(boundBounds.y - 424.5) < 1e-6,
    `expected labels.bound below local map 424.5, got ${boundBounds.y}`,
  );
  const publicIndexBounds = _getBounds(
    input,
    source,
    "locations.0.publicIndex",
  );
  const publicCenterX = 500 + 36 * 3.8;
  const publicCenterY = 180 + 44 * 2.2;
  assert.ok(
    publicIndexBounds.x >= publicCenterX - 8 &&
      publicIndexBounds.x + publicIndexBounds.width <= publicCenterX + 8 &&
      publicIndexBounds.y >= publicCenterY - 8 &&
      publicIndexBounds.y + publicIndexBounds.height <= publicCenterY + 8,
    `expected publicIndex inside r=8 badge, got ${JSON.stringify(publicIndexBounds)}`,
  );
});

test("bounded location clamps extreme post-clearance bounds without emitting invalid-input", () => {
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
