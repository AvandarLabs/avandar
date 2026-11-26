/** Shelter Usable Area Capacity face, lift, outline, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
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
  assert.ok(
    _hasIssue(interReport, "copy.usable", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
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
  const heavy = _patchStrokeScale(5);
  const liftedBounds = _getBounds(wideGross, normal, "copy.gross");
  const sleepingNormal = _getBounds(allSleeping, normal, "copy.gross");
  const sleepingHeavy = _getBounds(allSleeping, heavy, "copy.gross");
  assert.ok(
    Math.abs(liftedBounds.y + liftedBounds.height - 120.5) < 1e-6,
    `expected lifted row-0 tile top 120.5, got ${liftedBounds.y + liftedBounds.height}`,
  );
  assert.ok(
    Math.abs(sleepingNormal.y + sleepingNormal.height - 144) < 1e-6 &&
      Math.abs(sleepingHeavy.y + sleepingHeavy.height - 140) < 1e-6,
    `expected outline tops 144 vs 140, got ${sleepingNormal.y + sleepingNormal.height} vs ${sleepingHeavy.y + sleepingHeavy.height}`,
  );
});

test("shelter-usable-area-capacity enforces obstacle-free clearance between role legend rows", () => {
  const base = stockContracts[preset].defaultInput;
  const stackedInput: Input = {
    ...base,
    copy: { ...base.copy, sleeping: "W".repeat(48) },
  };
  const compact = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.8,
    weight: 700,
    letterSpacing: 0.25,
  });
  const tall = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.3,
    weight: 700,
    letterSpacing: 0.25,
  });
  assert.equal(fixtures.report(preset, stackedInput, compact).ok, true);
  const tallReport = fixtures.report(preset, stackedInput, tall);
  assert.equal(tallReport.ok, false);
  assert.ok(
    _hasIssue(tallReport, "copy.sleeping", "height-overflow") &&
      _hasIssue(tallReport, "copy.circulation", "height-overflow"),
    JSON.stringify(tallReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tall, 150);
  }, /copy\.(?:sleeping|circulation)/);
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
      report.issues.filter((issue) => {
        return issue.reason === "invalid-input";
      }),
      [],
    );
  });
});
