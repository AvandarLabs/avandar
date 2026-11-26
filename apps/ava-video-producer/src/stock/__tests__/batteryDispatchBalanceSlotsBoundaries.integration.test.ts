/** Battery Dispatch Balance orientation, terminal, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/BatteryDispatchBalance/BatteryDispatchBalance.schema";

const preset = "battery-dispatch-balance";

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
              default: "$atomic.strokeWidth.extreme",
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

function _createCapacityCollisionInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    orientation: "horizontal",
    windows: {
      chargeLabel: "Charge",
      dispatchLabel: "Dispatch",
      sourceLabel: "Source",
      loadLabel: "Load",
    },
    decision: { actorLabel: "Operator", actionLabel: "Dispatch" },
    copy: {
      capacity: `${"W".repeat(13)} ${"W".repeat(12)}`,
      stored: "Stored",
      input: "Input",
      delivered: "Delivered",
      chargeLoss: "Loss A",
      dischargeLoss: "Loss B",
      unit: "kWh",
      disclaimer: "Note",
    },
  };
}

test("battery dispatch balance enforces obstacle-free vertical clearance between copy.capacity and battery.capacityKwh", () => {
  const collisionInput = _createCapacityCollisionInput();
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.25,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.8,
    weight: 700,
    letterSpacing: 0.25,
  });

  const passReport = fixtures.report(preset, collisionInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));

  const failReport = fixtures.report(preset, collisionInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.capacity", "height-overflow") &&
      _hasIssue(failReport, "battery.capacityKwh", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collisionInput, tallSource, 150);
  }, /copy\.capacity|battery\.capacityKwh/);
});

test("battery dispatch balance bounds labels around terminal and casing in horizontal and vertical layouts", () => {
  const horizontalInput = stockContracts[preset].defaultInput;
  const verticalInput: Input = { ...horizontalInput, orientation: "vertical" };
  const figtree = fixtures.theme("figtreeStudio");

  const horizontalCapValue = _getBounds(
    horizontalInput,
    figtree,
    "battery.capacityKwh",
  );
  assert.ok(
    horizontalCapValue.y + horizontalCapValue.height <= 220,
    `expected horizontal capacity value above battery vessel, got ${JSON.stringify(horizontalCapValue)}`,
  );

  const verticalCap = _getBounds(verticalInput, figtree, "copy.capacity");
  assert.ok(
    verticalCap.x >= 484,
    `expected vertical copy.capacity right of battery casing, got ${JSON.stringify(verticalCap)}`,
  );

  const verticalSource = _getBounds(
    verticalInput,
    figtree,
    "windows.sourceLabel",
  );
  assert.ok(
    verticalSource.x + verticalSource.width <= 320,
    `expected vertical sourceLabel left of battery casing, got ${JSON.stringify(verticalSource)}`,
  );
});

test("battery dispatch balance clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      capacity: `${"W".repeat(13)} ${"W".repeat(12)}`,
      stored: `${"W".repeat(13)} ${"W".repeat(12)}`,
      chargeLoss: `${"W".repeat(13)} ${"W".repeat(12)}`,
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
