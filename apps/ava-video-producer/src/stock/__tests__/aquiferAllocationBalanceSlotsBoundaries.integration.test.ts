/** Aquifer Allocation Balance request-box, badge, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/AquiferAllocationBalance/AquiferAllocationBalance.schema";

const preset = "aquifer-allocation-balance";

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

function _createBoundaryCollisionInput(scopeLabel: string): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    boundary: {
      label: `${"W".repeat(21)} ${"W".repeat(21)}`,
      periodLabel: "Period",
      scopeLabel,
    },
    decision: { actorLabel: "Planner", actionLabel: "Approve" },
    copy: {
      initial: "Initial",
      recharge: "Recharge",
      naturalOutflow: "Outflow",
      requested: "Request",
      approved: "Approved",
      unallocated: "Unmet",
      final: "Final",
      unit: "m3",
      disclaimer: "Note",
    },
  };
}

function _patchCornerScale(scale: number): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selected: scale } },
          semantic: { corner: { scale: "$atomic.multiplier.selected" } },
        },
      },
    },
  });
}

function _patchThickReservoirStroke(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { thick: 4 },
            multiplier: { selected: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.thick",
              scale: "$atomic.multiplier.selected",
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
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              hairline: "$atomic.strokeWidth.extreme",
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

test("aquifer allocation balance enforces obstacle-free vertical clearance between boundary.label and boundary.scopeLabel", () => {
  const themeSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.8,
    weight: 400,
  });
  const whitespaceInput = _createBoundaryCollisionInput("   ");
  const collidingInput = _createBoundaryCollisionInput("Scope");

  const passReport = fixtures.report(preset, whitespaceInput, themeSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, whitespaceInput, themeSource, 150);
  });

  const failReport = fixtures.report(preset, collidingInput, themeSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "boundary.label", "height-overflow") &&
      _hasIssue(failReport, "boundary.scopeLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.ok(
    _getBounds(collidingInput, themeSource, "boundary.label").height <
      _getBounds(whitespaceInput, themeSource, "boundary.label").height,
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, themeSource, 150);
  }, /boundary\.(label|scopeLabel)/);
});

test("aquifer allocation balance tightens cutaway.requested under rounded corner scale and keeps keys inside circles", () => {
  const input = stockContracts[preset].defaultInput;
  const normalSource = _patchCornerScale(1);
  const roundedSource = _patchCornerScale(3);

  const normalRequested = _getBounds(input, normalSource, "cutaway.requested");
  const roundedRequested = _getBounds(
    input,
    roundedSource,
    "cutaway.requested",
  );
  assert.ok(
    roundedRequested.x > normalRequested.x &&
      roundedRequested.width < normalRequested.width,
    `expected rounded cell corner to inset cutaway.requested: ${JSON.stringify({ normalRequested, roundedRequested })}`,
  );

  const rechargeKey = _getBounds(input, normalSource, "flowKeys.recharge");
  assert.ok(
    rechargeKey.width < 19 && rechargeKey.height <= 19,
    `expected circular chord bounds inside r=10 badge, got ${JSON.stringify(rechargeKey)}`,
  );

  const thickStrokeSource = _patchThickReservoirStroke();
  const unitBounds = _getBounds(input, thickStrokeSource, "copy.unit");
  assert.ok(
    unitBounds.x >= 726,
    `expected copy.unit right of expanded reservoir tank at x=726, got ${JSON.stringify(unitBounds)}`,
  );
});

test("aquifer allocation balance clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedInput: Input = {
    ...base,
    boundary: {
      label: `${"W".repeat(21)} ${"W".repeat(21)}`,
      periodLabel: `${"W".repeat(21)} ${"W".repeat(21)}`,
      scopeLabel: "W".repeat(44),
    },
    copy: {
      ...base.copy,
      requested: `${"W".repeat(13)} ${"W".repeat(13)}`,
    },
  };
  const extremeSource = _patchExtremeOverflowTheme();
  const slots = fixtures.slots(preset, wrappedInput, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );

  const report = fixtures.report(preset, wrappedInput, extremeSource);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
