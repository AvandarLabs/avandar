/** Shelter Usable Area Capacity face, lift, outline, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getShelterClearanceRelations } from "../presets/ShelterUsableAreaCapacity/getShelterUsableAreaCapacityTextSlots/getShelterClearanceRelations";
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
import type { Input } from "../presets/ShelterUsableAreaCapacity/ShelterUsableAreaCapacity.schema";

const preset = "shelter-usable-area-capacity";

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

function _checkWhitespaceLegendCollision(
  input: Input,
  source: VideoThemeSource,
): TextFitReport {
  const peerSlots: TextSlot[] = fixtures
    .slots(preset, input, source)
    .map((slot) => {
      return {
        ...slot,
        y: slot.slotId === "copy.storage" ? 95 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    });
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: withStockTextClearance(peerSlots, getShelterClearanceRelations()),
  });
}

test("shelter-usable-area-capacity admits JetBrains Mono and rejects Inter above place divisions", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput: Input = {
    ...base,
    copy: { ...base.copy, usable: "W".repeat(42) },
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 3.3,
    weight: 700,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.3,
    weight: 700,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(_hasIssue(interReport, "copy.usable", "height-overflow"));
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /copy\.usable/);
});

test("shelter-usable-area-capacity tightens copy.gross against lifted excluded tiles and scaled outline", () => {
  const base = stockContracts[preset].defaultInput;
  const wideGross: Input = {
    ...base,
    copy: { ...base.copy, gross: "W".repeat(32) },
  };
  const allSleeping: Input = {
    ...wideGross,
    floorTiles: wideGross.floorTiles.map((tile) => {
      return { ...tile, role: "sleeping" as const };
    }),
  };
  const normal = _patchStrokeScale(1);
  const heavy = _patchStrokeScale(3);
  const liftedBounds = _getBounds(wideGross, normal, "copy.gross");
  const sleepingNormal = _getBounds(allSleeping, normal, "copy.gross");
  const sleepingHeavy = _getBounds(allSleeping, heavy, "copy.gross");
  assert.ok(
    Math.abs(liftedBounds.y + liftedBounds.height - 120.5) < 1e-6,
    `expected lifted row-0 tile top 120.5, got ${liftedBounds.y + liftedBounds.height}`,
  );
  assert.ok(
    Math.abs(sleepingNormal.y + sleepingNormal.height - 144) < 1e-6 &&
      Math.abs(sleepingHeavy.y + sleepingHeavy.height - 142) < 1e-6,
    `expected outline tops 144 vs 142, got ${sleepingNormal.y + sleepingNormal.height} vs ${sleepingHeavy.y + sleepingHeavy.height}`,
  );
});

test("shelter-usable-area-capacity skips whitespace role row transitively across both peers", () => {
  const base = stockContracts[preset].defaultInput;
  const style = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    weight: 700,
    letterSpacing: 0.15,
  });
  const pairedInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      sleeping: "W".repeat(40),
      circulation: " ",
      storage: "Storage",
    },
  };
  const openInput: Input = {
    ...pairedInput,
    copy: { ...pairedInput.copy, storage: " " },
  };
  assert.equal(fixtures.report(preset, pairedInput, style).ok, true);
  const openSleeping = _getBounds(openInput, style, "copy.sleeping");
  const pairedSleeping = _getBounds(pairedInput, style, "copy.sleeping");
  assert.ok(
    pairedSleeping.y + pairedSleeping.height <
      openSleeping.y + openSleeping.height,
  );
  const colliding = _checkWhitespaceLegendCollision(pairedInput, style);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "copy.sleeping", "height-overflow"));
  assert.ok(_hasIssue(colliding, "copy.storage", "height-overflow"));
});

test("shelter-usable-area-capacity clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  const dense = stockContracts[preset].fixtures[2].input;
  [stockContracts[preset].defaultInput, dense].forEach((input) => {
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
