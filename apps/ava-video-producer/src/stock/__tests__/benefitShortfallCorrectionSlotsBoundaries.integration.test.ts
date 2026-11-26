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

test("benefit shortfall correction enforces obstacle-free vertical clearance between labels.stated and totals.stated", () => {
  const base = stockContracts[preset].defaultInput;
  const collisionInput: Input = {
    ...base,
    exampleLabel: "Ex",
    people: { participant: "Person", worker: "Worker" },
    payments: [{ ...base.payments[0], label: "Pay" }],
    unitLabel: "Unit",
    showTotals: true,
    labels: {
      stated: `${"W".repeat(12)} ${"W".repeat(12)}`,
      received: "Recv",
      correction: "Corr",
      unresolved: "Miss",
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 400,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 3.8,
    weight: 400,
  });

  const passReport = fixtures.report(preset, collisionInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));

  const failReport = fixtures.report(preset, collisionInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "labels.stated", "height-overflow") &&
      _hasIssue(failReport, "totals.stated", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collisionInput, tallSource, 150);
  }, /(labels|totals)\.stated/);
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
