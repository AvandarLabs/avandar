/** Dose Cohort Return Paths face, arch, moving-column, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/DoseCohortReturnPaths/DoseCohortReturnPaths.schema";

const preset = "dose-cohort-return-paths";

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

test("dose cohort return paths admits JetBrains Mono and rejects Inter on the same visit-header boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    visits: [
      { ...base.visits[0], label: "W".repeat(12) },
      ...base.visits.slice(1),
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 3.4,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.4,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "visits.0.label", "height-overflow") &&
      _hasIssue(interReport, "visits.0.fraction", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /visits\.0\./);
});

test("dose cohort return paths shifts moving visit columns and checks VisitArch apex clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const noFractionsInput: Input = {
    ...base,
    showFractions: false,
    visits: [
      { ...base.visits[0], label: "W".repeat(18) },
      ...base.visits.slice(1),
    ],
  };
  const clearSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.5,
    weight: 700,
  });
  const archHitSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 5.0,
    weight: 700,
  });
  const visitBounds = _getBounds(
    noFractionsInput,
    clearSource,
    "visits.0.label",
  );
  assert.ok(
    Math.abs(visitBounds.y + visitBounds.height - 158.5) < 1e-6,
    `expected VisitArch apex 158.5, got ${visitBounds.y + visitBounds.height}`,
  );
  assert.equal(fixtures.report(preset, noFractionsInput, clearSource).ok, true);
  const hitReport = fixtures.report(preset, noFractionsInput, archHitSource);
  assert.equal(hitReport.ok, false);
  assert.ok(
    _hasIssue(hitReport, "visits.0.label", "height-overflow"),
    JSON.stringify(hitReport.issues),
  );
});

test("dose cohort return paths enforces obstacle-free vertical clearance between adjacent participant labels", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    participants: [
      { ...base.participants[0], label: `${"W".repeat(10)} ${"W".repeat(7)}` },
      ...base.participants.slice(1),
    ],
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
    letterSpacing: 0.1,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.1,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "participants.0.label", "height-overflow") &&
      _hasIssue(tallReport, "participants.1.label", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /participants\.[01]\.label/);
});

test("dose cohort return paths clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[4].input,
  ].forEach((input) => {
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
  });
});
