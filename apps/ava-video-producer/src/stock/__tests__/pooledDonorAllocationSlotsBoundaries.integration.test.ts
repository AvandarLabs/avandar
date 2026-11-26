/** Pooled Donor Allocation face, clearance, scoop, and witness bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SupportAllocationAlignmentGisFixtures as fixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PooledDonorAllocation/PooledDonorAllocation.schema";

const preset = "pooled-donor-allocation";

function _getMinimumInput(): Input {
  return stockContracts[preset].fixtures[1].input;
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

type ZeroStaggerDataOptions = {
  font: string;
  lineHeight: number;
  weight?: number;
  letterSpacing?: number;
};

function _patchZeroStaggerData(
  options: Readonly<ZeroStaggerDataOptions>,
): VideoThemeSource {
  const { font, lineHeight, weight = 400, letterSpacing } = options;
  const trackingAtomic =
    letterSpacing !== undefined
      ? { letterSpacing: { selected: letterSpacing } }
      : {};
  const trackingSemantic =
    letterSpacing !== undefined
      ? { letterSpacing: "$atomic.letterSpacing.selected" }
      : {};
  return fixtures.patchTheme({
    font,
    lineHeight,
    patch: {
      lineHeights: { selected: String(lineHeight) },
      other: {
        video: {
          atomic: {
            fontFamily: { selected: font },
            fontWeight: { selected: weight },
            multiplier: { zero: 0 },
            ...trackingAtomic,
          },
          semantic: {
            motion: { staggerScale: "$atomic.multiplier.zero" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.selected",
                  lineHeight: "$lineHeights.selected",
                  ...trackingSemantic,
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

test("pooled donor allocation admits JetBrains Mono and rejects Inter when pool label reaches remaining copy", () => {
  const base = _getMinimumInput();
  const boundaryInput: Input = {
    ...base,
    labels: { ...base.labels, pool: "W".repeat(26) },
  };
  const monoSource = _patchZeroStaggerData({
    font: "jetbrainsMono",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.3,
  });
  const interSource = _patchZeroStaggerData({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.3,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "labels.pool", "height-overflow") &&
      _hasIssue(interReport, "labels.remaining", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /labels\.(pool|remaining)/);
});

test("pooled donor allocation enforces obstacle-free vertical clearance between pool and remaining labels", () => {
  const base = _getMinimumInput();
  const tallTheme = _patchZeroStaggerData({
    font: "inter",
    lineHeight: 2.2,
    weight: 700,
    letterSpacing: 0.3,
  });
  const threeLinePool = "W".repeat(26);
  const controlInput: Input = {
    ...base,
    showAllocationTotals: false,
    labels: { ...base.labels, pool: threeLinePool, remaining: "" },
  };
  const collidingInput: Input = {
    ...base,
    showAllocationTotals: false,
    labels: { ...base.labels, pool: threeLinePool, remaining: "Still in pool" },
  };
  const passReport = fixtures.report(preset, controlInput, tallTheme);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, controlInput, tallTheme, 150);
  });
  const failReport = fixtures.report(preset, collidingInput, tallTheme);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "labels.pool", "height-overflow") &&
      _hasIssue(failReport, "labels.remaining", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, collidingInput, tallTheme, 150);
  }, /labels\.(pool|remaining)/);
});

test("pooled donor allocation declares exact live pool and envelope credit witnesses", () => {
  const slots = fixtures.slots(
    preset,
    stockContracts[preset].defaultInput,
    fixtures.theme(),
  );
  const poolSlot = slots.find((slot) => {
    return slot.slotId === "pool.remaining";
  });
  const requestZero = slots.find((slot) => {
    return slot.slotId === "requests.0.allocatedCredits";
  });
  assert.ok(poolSlot?.envelopeTexts?.includes("0"));
  assert.ok(poolSlot?.envelopeTexts?.includes("1"));
  assert.ok(poolSlot?.envelopeTexts?.includes("10"));
  assert.deepEqual(requestZero?.envelopeTexts, ["0", "5"]);
});

test("pooled donor allocation detects later-token occlusion on overlapping pooling paths", () => {
  const source = _patchZeroStaggerData({
    font: "figtreeStudio",
    lineHeight: 1.5,
  });
  const clearReport = fixtures.report(preset, _getMinimumInput(), source);
  assert.equal(clearReport.ok, true, JSON.stringify(clearReport.issues));
  const defaultReport = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    source,
  );
  assert.equal(defaultReport.ok, false);
  assert.ok(
    defaultReport.issues.some((issue) => {
      return (
        issue.slotId.startsWith("tokens.") && issue.slotId.endsWith(".mark")
      );
    }),
    JSON.stringify(defaultReport.issues),
  );
});

test("pooled donor allocation clamps collapsed post-clearance bounds without invalid-input issues", () => {
  const denseInput = stockContracts[preset].fixtures[2].input;
  const report = fixtures.report(preset, denseInput, fixtures.extremeTheme());
  assert.equal(report.ok, false);
  assert.equal(
    report.issues.filter((issue) => {
      return issue.reason === "invalid-input";
    }).length,
    0,
    JSON.stringify(report.issues),
  );
});
