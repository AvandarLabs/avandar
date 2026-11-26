/** Benefit Shortfall Correction pointer, hand, token, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/BenefitShortfallCorrection/BenefitShortfallCorrection.schema";

const preset = "benefit-shortfall-correction";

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
              emphasis: "$atomic.strokeWidth.extreme",
              heavy: "$atomic.strokeWidth.extreme",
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

function _createPaymentPeerInput(secondPaymentLabel: string): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    exampleLabel: "Ex",
    people: { participant: "Person", worker: "Worker" },
    payments: [
      {
        id: "p1",
        label: "WWWWWWW WWWWWWW WWWWWWWW",
        statedUnits: 4,
        receivedUnits: 2,
        correctionUnits: 1,
      },
      {
        id: "p2",
        label: secondPaymentLabel,
        statedUnits: 4,
        receivedUnits: 3,
        correctionUnits: 1,
      },
    ],
    unitLabel: "Unit",
    showTotals: true,
    labels: {
      stated: "Stated",
      received: "Recv",
      correction: "Corr",
      unresolved: "Miss",
    },
  };
}

test("benefit shortfall correction enforces obstacle-free vertical clearance between payments.0.label and payments.1.label", () => {
  const themeSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 4.5,
    weight: 700,
    letterSpacing: 0.4,
  });
  const whitespaceInput = _createPaymentPeerInput("   ");
  const collidingInput = _createPaymentPeerInput("Month 2");

  const passReport = fixtures.report(preset, whitespaceInput, themeSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, whitespaceInput, themeSource, 150);
  });

  const failReport = fixtures.report(preset, collidingInput, themeSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "payments.0.label", "height-overflow") &&
      _hasIssue(failReport, "payments.1.label", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.ok(
    _getBounds(collidingInput, themeSource, "payments.0.label").height <
      _getBounds(whitespaceInput, themeSource, "payments.0.label").height,
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, themeSource, 150);
  }, /payments\.[01]\.label/);
});

function _patchIsolatedQuantityTotalFailure(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    lineHeight: 1.5,
    patch: {
      lineHeights: { tightTotal: "1.3" },
      other: {
        video: {
          atomic: { fontFamily: { monoTotal: "jetbrainsMono" } },
          semantic: {
            text: {
              graphic: {
                body: {
                  family: "$atomic.fontFamily.monoTotal",
                  size: "$fontSizes.2xl",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.tightTotal",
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

test("benefit shortfall correction throws directly in QuantityTotal when only totals fail", () => {
  const input = stockContracts[preset].defaultInput;
  const source = _patchIsolatedQuantityTotalFailure();
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.every((issue) => {
      return issue.slotId.startsWith("totals.");
    }) && _hasIssue(report, "totals.stated", "line-overlap"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, source, 150);
  }, /totals\.stated/);
});

test("benefit shortfall correction bounds payment labels, totals, and unitLabel against pointer, hand, and token", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const figtree = fixtures.theme("figtreeStudio");

  const paymentLabelBounds = _getBounds(dense, figtree, "payments.0.label");
  assert.ok(
    paymentLabelBounds.x + paymentLabelBounds.width <= 278.01,
    `expected payments.0.label left of GapPointer at x=278, got ${JSON.stringify(paymentLabelBounds)}`,
  );

  const receivedTotalBounds = _getBounds(dense, figtree, "totals.received");
  assert.ok(
    receivedTotalBounds.y + receivedTotalBounds.height <= 278.01,
    `expected totals.received above GapPointer at y=278, got ${JSON.stringify(receivedTotalBounds)}`,
  );

  const unresolvedBounds = _getBounds(dense, figtree, "labels.unresolved");
  assert.ok(
    unresolvedBounds.x + unresolvedBounds.width <= 948.51,
    `expected labels.unresolved left of CorrectionHand at x=948.5, got ${JSON.stringify(unresolvedBounds)}`,
  );

  const unitBounds = _getBounds(dense, figtree, "unitLabel");
  assert.ok(
    unitBounds.y >= 535.99,
    `expected unitLabel below second-row correction token start y=536, got ${JSON.stringify(unitBounds)}`,
  );
});

test("benefit shortfall correction clamps extreme post-clearance bounds without emitting invalid-input", () => {
  const dense = stockContracts[preset].fixtures[2].input;
  const extremeSource = _patchExtremeOverflowTheme();
  const slots = fixtures.slots(preset, dense, extremeSource);
  assert.ok(
    slots.every((slot) => {
      return (
        slot.availableBounds === undefined ||
        (slot.availableBounds.width >= 0.01 &&
          slot.availableBounds.height >= 0.01)
      );
    }),
  );

  const report = fixtures.report(preset, dense, extremeSource);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }),
    [],
  );
});
