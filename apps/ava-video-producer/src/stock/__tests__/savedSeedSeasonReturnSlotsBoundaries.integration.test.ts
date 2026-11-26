/** Saved Seed Season Return face, cultivator, crop, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SavedSeedSeasonReturn/SavedSeedSeasonReturn.schema";

const preset = "saved-seed-season-return";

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
    font: "figtreeStudio",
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

test("saved-seed-season-return admits JetBrains Mono and rejects Inter on balance-to-quantity clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    balanceLabels: { ...base.balanceLabels, currentUse: "W".repeat(28) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.8,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "balanceLabels.currentUse", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /balanceLabels\.currentUse/);
});

test("saved-seed-season-return detects lifted cultivator head collision on seasons while zero reserve clears", () => {
  const base = stockContracts[preset].defaultInput;
  const zeroReserve: Input = {
    ...base,
    crop: {
      ...base.crop,
      reservedQuantity: 0,
      storageLossQuantity: 0,
      sownQuantity: 0,
    },
  };
  const heavyPerson = _patchStrokeScale(6);
  const liftedReport = fixtures.report(preset, base, heavyPerson);
  assert.equal(liftedReport.ok, false);
  assert.ok(
    _hasIssue(liftedReport, "seasons.harvestLabel", "height-overflow"),
    JSON.stringify(liftedReport.issues),
  );
  assert.equal(fixtures.report(preset, zeroReserve, heavyPerson).ok, true);
});

test("saved-seed-season-return tightens crop bounds against scaled bean Bezier and grain strokes", () => {
  const base = stockContracts[preset].defaultInput;
  const grainInput: Input = {
    ...base,
    crop: { ...base.crop, symbol: "grain" },
  };
  const normal = _patchStrokeScale(1);
  const heavy = _patchStrokeScale(4);
  const beanNormal = _getBounds(base, normal, "crop.label");
  const beanHeavy = _getBounds(base, heavy, "crop.label");
  assert.ok(beanHeavy.x + beanHeavy.width < beanNormal.x + beanNormal.width);
  const grainNormal = _getBounds(grainInput, normal, "crop.unitLabel");
  const grainHeavy = _getBounds(grainInput, heavy, "crop.unitLabel");
  assert.ok(
    grainHeavy.x > grainNormal.x &&
      Math.abs(grainHeavy.x - (422 + 4 / Math.SQRT2)) < 1e-6,
    `expected grain right extent ${422 + 4 / Math.SQRT2}, got ${grainHeavy.x}`,
  );
});

test("saved-seed-season-return enforces symmetric obstacle-free clearance between balance labels and quantities", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    balanceLabels: { ...base.balanceLabels, currentUse: "W".repeat(28) },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "balanceLabels.currentUse", "height-overflow") &&
      _hasIssue(tallReport, "quantities.0", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /balanceLabels\.currentUse|quantities\.0/);
});

test("saved-seed-season-return clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  const base = stockContracts[preset].defaultInput;
  const coopInput: Input = {
    ...base,
    cultivator: { ...base.cultivator, mode: "cooperative" },
  };
  [base, coopInput].forEach((input) => {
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
