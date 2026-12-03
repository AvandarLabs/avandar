/** Benefit Shortfall Correction checked SVG paint parity across frames. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getBenefitTimelineFromTheme } from "../presets/BenefitShortfallCorrection/BenefitShortfallCorrectionTextGeometry";
import { getPaymentUnitGeometryFromPayment } from "../presets/BenefitShortfallCorrection/getPaymentUnitGeometryFromPayment";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/BenefitShortfallCorrection/BenefitShortfallCorrection.schema";

const preset = "benefit-shortfall-correction";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertMotionAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getBenefitTimelineFromTheme(input, theme)[frame];
  const expectedUnits = input.payments.flatMap((payment, index) => {
    return Array.from({ length: payment.statedUnits }, (_unused, unitIndex) => {
      return getPaymentUnitGeometryFromPayment({
        payment,
        frame,
        index,
        unitIndex,
        motion,
      });
    });
  });
  assert.equal(expectedUnits.length, pose.units.length);
  expectedUnits.forEach((live, unitOffset) => {
    const sampled = pose.units[unitOffset];
    assert.ok(
      Math.abs(live.x - sampled.x) < 1e-5 &&
        Math.abs(live.tokenY - sampled.tokenY) < 1e-5 &&
        live.isHandling === sampled.isHandling,
      `frame ${frame} unit ${unitOffset}: motion mismatch`,
    );
  });
}

function _extractSlotIds(markup: string): string[] {
  return [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
    return match[1];
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertMotionAgreement(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  const slots = fixtures.slots(preset, input, source);
  assert.equal(new Set(_extractSlotIds(markup)).size, slots.length);
  slots.forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("benefit shortfall correction painted SVG spans match preflight across payment and handling frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const denseInput = stockContracts[preset].fixtures[2].input;
  [defaultInput, denseInput].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [20, 48, 65, 86, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenTotalsMarkup = fixtures.render(
    preset,
    { ...defaultInput, showTotals: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenTotalsMarkup, /data-text-slot="totals\./);
  assert.doesNotMatch(hiddenTotalsMarkup, /data-quantity-total=/);
});

test("benefit shortfall correction admits and paints all twelve primary face and weight instances", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, defaultInput, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(defaultInput, source, 150);
    });
  });
});

test("benefit shortfall correction rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphInput: Input = {
    ...base,
    unitLabel: "Credits 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "unitLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });

  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});
