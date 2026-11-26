/** Aquifer Allocation Balance checked SVG paint parity across motion frames. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { interpolateFiniteRange } from "../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { getAquiferTimelineFromTheme } from "../presets/AquiferAllocationBalance/AquiferAllocationBalanceTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/AquiferAllocationBalance/AquiferAllocationBalance.schema";

const preset = "aquifer-allocation-balance";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertMotionAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getAquiferTimelineFromTheme(input, theme)[frame];
  const reach = motion.ramp(frame, 28, motion.whip, motion.travel.easing);
  const set = motion.ramp(frame, 36, motion.scale(14), motion.travel.easing);
  const recharge = motion.ramp(
    frame,
    36,
    motion.scale(30),
    motion.travel.easing,
  );
  const withdraw = motion.ramp(
    frame,
    72,
    motion.scale(36),
    motion.travel.easing,
  );
  const share = input.flows.requestedWithdrawalM3
    ? input.flows.approvedWithdrawalM3 / input.flows.requestedWithdrawalM3
    : 0;
  const knobX = 220 + 100 * share * set;
  const handX = 190 + (knobX - 190) * reach;
  const peak = input.aquifer.initialM3 + input.flows.rechargeM3;
  const final =
    peak - input.flows.naturalOutflowM3 - input.flows.approvedWithdrawalM3;
  const storage = withdraw
    ? interpolateFiniteRange({ from: peak, to: final, progress: withdraw })
    : interpolateFiniteRange({
        from: input.aquifer.initialM3,
        to: peak,
        progress: recharge,
      });
  const height = 150 * (storage / input.aquifer.diagramCapacityM3);
  assert.ok(
    Math.abs(knobX - pose.knobX) < 1e-5 &&
      Math.abs(handX - pose.handX) < 1e-5 &&
      Math.abs(height - pose.storageHeight) < 1e-5,
    `frame ${frame}: motion mismatch`,
  );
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

test("aquifer allocation balance painted SVG spans match preflight and timeline across frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const hiddenInput: Input = { ...defaultInput, showUnallocatedRequest: false };
  assert.equal(fixtures.report(preset, defaultInput, source).ok, true);
  [24, 42, 90, 150].forEach((frame) => {
    _assertPaintedFrame(defaultInput, source, frame);
  });

  const hiddenMarkup = fixtures.render(preset, hiddenInput, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="flowKeys\.unallocated"/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="budget\.unallocated\./);
});

test("aquifer allocation balance admits and paints all twelve primary face and weight instances", () => {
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

test("aquifer allocation balance rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphInput: Input = {
    ...base,
    copy: { ...base.copy, unit: "m3 界" },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "copy.unit" &&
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
