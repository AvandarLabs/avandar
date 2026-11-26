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

function _createPeerClearanceInput(actorLabel: string): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    orientation: "horizontal",
    windows: {
      chargeLabel: `${"W".repeat(15)} ${"W".repeat(15)}`,
      dispatchLabel: "Dispatch",
      sourceLabel: "Source",
      loadLabel: "Load",
    },
    decision: { actorLabel, actionLabel: "Dispatch" },
    copy: {
      capacity: "Capacity",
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

test("battery dispatch balance enforces obstacle-free vertical clearance between windows.chargeLabel and decision.actorLabel", () => {
  const themeSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.9,
    weight: 700,
    letterSpacing: 0.35,
  });
  const whitespaceInput = _createPeerClearanceInput("   ");
  const collidingInput = _createPeerClearanceInput("Operator");

  const passReport = fixtures.report(preset, whitespaceInput, themeSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, whitespaceInput, themeSource, 150);
  });

  const failReport = fixtures.report(preset, collidingInput, themeSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "windows.chargeLabel", "height-overflow") &&
      _hasIssue(failReport, "decision.actorLabel", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.ok(
    _getBounds(collidingInput, themeSource, "windows.chargeLabel").height <
      _getBounds(whitespaceInput, themeSource, "windows.chargeLabel").height,
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, themeSource, 150);
  }, /windows\.chargeLabel|decision\.actorLabel/);
});

test("battery dispatch balance bounds labels around channels and casing in horizontal and vertical layouts", () => {
  const horizontalInput = stockContracts[preset].defaultInput;
  const verticalInput: Input = { ...horizontalInput, orientation: "vertical" };
  const figtree = fixtures.theme("figtreeStudio");
  const horizontalSource = _getBounds(
    horizontalInput,
    figtree,
    "windows.sourceLabel",
  );
  const horizontalLoad = _getBounds(
    horizontalInput,
    figtree,
    "windows.loadLabel",
  );
  const verticalCapValue = _getBounds(
    verticalInput,
    figtree,
    "battery.capacityKwh",
  );
  const verticalCapLabel = _getBounds(verticalInput, figtree, "copy.capacity");
  const verticalSource = _getBounds(
    verticalInput,
    figtree,
    "windows.sourceLabel",
  );
  assert.ok(horizontalSource.y + horizontalSource.height <= 286.01);
  assert.ok(horizontalLoad.y + horizontalLoad.height <= 286.01);
  assert.ok(verticalCapValue.x >= 485);
  assert.ok(verticalCapLabel.x >= 470);
  assert.ok(verticalSource.x + verticalSource.width <= 396.01);
});

function _patchVerticalOperatorCollisionTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    lineHeight: 1.5,
    patch: {
      fontSizes: { operatorLarge: "28px" },
      lineHeights: { tallLoad: "15.9", operatorLine: "1.5" },
      other: {
        video: {
          atomic: {
            fontFamily: { mono: "jetbrainsMono" },
            letterSpacing: { wide: 0.4 },
            strokeWidth: { operatorStroke: 6 },
          },
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.tallLoad",
                  letterSpacing: "$atomic.letterSpacing.wide",
                  color: "$color.text",
                },
                secondary: {
                  family: "$atomic.fontFamily.mono",
                  size: "$fontSizes.operatorLarge",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.operatorLine",
                  stroke: "$atomic.strokeWidth.operatorStroke",
                  color: "$color.textMuted",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("battery dispatch balance rejects vertical windows.loadLabel overlapping equation.delivered.operator", () => {
  const base = stockContracts[preset].defaultInput;
  const verticalOverlapInput: Input = {
    ...base,
    orientation: "vertical",
    showLossChannels: false,
    windows: {
      chargeLabel: "Charge",
      dispatchLabel: "Dispatch",
      sourceLabel: "Source",
      loadLabel: "WWWWWWWWWWWWWWWW ggggggggggggggg",
    },
    decision: { actorLabel: "Operator", actionLabel: "Dispatch" },
    copy: {
      capacity: "Cap",
      stored: "",
      input: "",
      delivered: "",
      chargeLoss: "",
      dischargeLoss: "",
      unit: "kWh",
      disclaimer: "Note",
    },
  };
  const source = _patchVerticalOperatorCollisionTheme();
  const report = fixtures.report(preset, verticalOverlapInput, source);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "windows.loadLabel", "height-overflow") &&
      _hasIssue(report, "equation.delivered.operator", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, verticalOverlapInput, source, 150);
  }, /windows\.loadLabel|equation\.delivered\.operator/);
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
