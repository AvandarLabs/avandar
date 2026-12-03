/** Battery Dispatch Balance checked SVG paint parity across motion frames. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { interpolateFiniteRange } from "../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { getBatteryTimelineFromTheme } from "../presets/BatteryDispatchBalance/BatteryDispatchBalanceTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/BatteryDispatchBalance/BatteryDispatchBalance.schema";

const preset = "battery-dispatch-balance";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertMotionAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getBatteryTimelineFromTheme(input, theme)[frame];
  const reach = motion.ramp(frame, 68, motion.whip, motion.travel.easing);
  const charge = motion.ramp(frame, 36, motion.scale(30), motion.travel.easing);
  const dispatch = motion.ramp(
    frame,
    80,
    motion.scale(28),
    motion.travel.easing,
  );
  const handX = 449 + (480 - 449) * reach;
  const handY = 111 + (105 - 111) * reach;
  const peak =
    input.battery.initialStoredKwh +
    input.cycle.chargeInputKwh -
    input.cycle.chargeLossKwh;
  const final = peak - input.cycle.deliveredKwh - input.cycle.dischargeLossKwh;
  const stored = dispatch
    ? interpolateFiniteRange({ from: peak, to: final, progress: dispatch })
    : interpolateFiniteRange({
        from: input.battery.initialStoredKwh,
        to: peak,
        progress: charge,
      });
  const fillHeight = 150 * (stored / input.battery.capacityKwh);
  assert.ok(
    Math.abs(handX - pose.handX) < 1e-5 &&
      Math.abs(handY - pose.handY) < 1e-5 &&
      Math.abs(fillHeight - pose.fillHeight) < 1e-5,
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

test("battery dispatch balance painted SVG spans match preflight in horizontal and vertical modes", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const verticalInput: Input = { ...defaultInput, orientation: "vertical" };
  [defaultInput, verticalInput].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [24, 52, 72, 94, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenLossesMarkup = fixtures.render(
    preset,
    { ...defaultInput, showLossChannels: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenLossesMarkup, /data-loss-channel=/);
  assert.match(
    hiddenLossesMarkup,
    /data-text-slot="equation\.chargeLoss\.label"/,
  );
});

test("battery dispatch balance admits and paints all twelve primary face and weight instances", () => {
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

test("battery dispatch balance rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphInput: Input = {
    ...base,
    copy: { ...base.copy, unit: "kWh 界" },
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
