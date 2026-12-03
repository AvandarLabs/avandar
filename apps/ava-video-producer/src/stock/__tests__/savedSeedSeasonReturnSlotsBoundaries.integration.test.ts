/** Saved Seed Season Return face, cultivator, crop, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getSeedClearanceRelations } from "../presets/SavedSeedSeasonReturn/getSavedSeedSeasonReturnTextSlots/getSeedClearanceRelations";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../primitives/stockTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
  TextSlot,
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

function _checkWhitespaceChoiceCollision(
  input: Input,
  source: VideoThemeSource,
): TextFitReport {
  const peerSlots: TextSlot[] = fixtures
    .slots(preset, input, source)
    .map((slot) => {
      return {
        ...slot,
        y: slot.slotId === "seasons.harvestLabel" ? 130 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(peerSlots, getSeedClearanceRelations(input)),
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
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /balanceLabels\.currentUse/);
});

function _patchLiftedTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 1.5,
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { heavy: 3 },
            strokeWidth: { text: 6 },
          },
          semantic: {
            stroke: { scale: "$atomic.multiplier.heavy" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  stroke: "$atomic.strokeWidth.text",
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

test("saved-seed-season-return detects lifted cultivator head collision on seasons while zero reserve clears", () => {
  const base = stockContracts[preset].defaultInput;
  const wideSeasons: Input = {
    ...base,
    seasons: { ...base.seasons, harvestLabel: "gjpqy gjpqy gjpqy gjpqy" },
  };
  const zeroReserve: Input = {
    ...wideSeasons,
    crop: {
      ...base.crop,
      reservedQuantity: 0,
      storageLossQuantity: 0,
      sownQuantity: 0,
    },
  };
  const liftedTheme = _patchLiftedTheme();
  const liftedReport = fixtures.report(preset, wideSeasons, liftedTheme);
  assert.equal(liftedReport.ok, false);
  assert.ok(_hasIssue(liftedReport, "seasons.harvestLabel", "height-overflow"));
  assert.equal(fixtures.report(preset, zeroReserve, liftedTheme).ok, true);
});

test("saved-seed-season-return tightens crop bounds against scaled bean Bezier and grain strokes", () => {
  const base = stockContracts[preset].defaultInput;
  const grainInput: Input = {
    ...base,
    crop: { ...base.crop, symbol: "grain" },
  };
  const normal = _patchStrokeScale(1);
  const heavy = _patchStrokeScale(3);
  const beanNormal = _getBounds(base, normal, "crop.label");
  const beanHeavy = _getBounds(base, heavy, "crop.label");
  assert.ok(beanHeavy.x + beanHeavy.width < beanNormal.x + beanNormal.width);
  const grainNormal = _getBounds(grainInput, normal, "crop.unitLabel");
  const grainHeavy = _getBounds(grainInput, heavy, "crop.unitLabel");
  assert.ok(grainHeavy.x > grainNormal.x);
});

test("saved-seed-season-return skips whitespace choice transitively across both peers", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
  });
  const pairedInput: Input = {
    ...base,
    crop: { ...base.crop, label: "W".repeat(22) },
    cultivator: { ...base.cultivator, choiceLabel: " " },
    seasons: { ...base.seasons, harvestLabel: "Harvest" },
  };
  const openInput: Input = {
    ...pairedInput,
    seasons: { harvestLabel: " ", storageLabel: " ", plantingLabel: " " },
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const openCrop = _getBounds(openInput, style, "crop.label");
  const pairedCrop = _getBounds(pairedInput, style, "crop.label");
  assert.ok(pairedCrop.y + pairedCrop.height < openCrop.y + openCrop.height);
  const colliding = _checkWhitespaceChoiceCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "crop.label", "height-overflow"));
  assert.ok(_hasIssue(colliding, "seasons.harvestLabel", "height-overflow"));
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
      report.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});
