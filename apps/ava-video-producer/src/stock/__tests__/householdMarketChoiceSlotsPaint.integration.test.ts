/** Household Market Choice checked SVG paint parity across live poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getMarketProductPositionFromInputAndFrame } from "../presets/HouseholdMarketChoice/getMarketProductPositionFromInputAndFrame";
import { getShopperPoseFromInputAndFrame } from "../presets/HouseholdMarketChoice/getShopperPoseFromInputAndFrame";
import {
  getMarketBasketTotal,
  getMarketTimelineFromTheme,
} from "../presets/HouseholdMarketChoice/HouseholdMarketChoiceTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/HouseholdMarketChoice/HouseholdMarketChoice.schema";

const preset = "household-market-choice";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveSlotText(
  input: Readonly<Input>,
  slot: Readonly<TextSlot>,
  frame: number,
): string {
  if (slot.slotId !== "balance.value") {
    return slot.text;
  }
  const paid = frame >= 126 ? getMarketBasketTotal(input) : 0;
  return String(input.availableCredits - paid);
}

function _getLocalSlotPose(
  slot: Readonly<TextSlot>,
): { x: number; y: number } | undefined {
  return slot.slotId === "tender.total" ? { x: 0, y: 5 } : undefined;
}

function _getLiveTenderCoordinates(
  input: Readonly<Input>,
  motion: ReturnType<typeof makeVideoMotionFromTokens>,
  frame: number,
): { x: number; y: number } {
  const tenderShopper = getShopperPoseFromInputAndFrame({
    input,
    frame: Math.min(frame, 108),
    motion,
  });
  const payment = motion.ramp(frame, 108, motion.hero, motion.travel.easing);
  return {
    x:
      tenderShopper.x +
      45 +
      (790 - (tenderShopper.x + 45)) * Math.max(0, payment * 2 - 1),
    y:
      tenderShopper.y +
      10 +
      (484 - (tenderShopper.y + 10)) * Math.min(1, payment * 2),
  };
}

function _assertLiveMarketAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
  markup: string,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getMarketTimelineFromTheme(input, theme)[frame];
  const liveProduct0 = getMarketProductPositionFromInputAndFrame({
    input,
    frame,
    index: 0,
    motion,
  });
  const liveShopper = getShopperPoseFromInputAndFrame({ input, frame, motion });
  const liveTender = _getLiveTenderCoordinates(input, motion, frame);
  assert.ok(
    Math.abs(liveProduct0.x - pose.products[0].x) < 1e-5 &&
      Math.abs(liveProduct0.y - pose.products[0].y) < 1e-5 &&
      Math.abs(liveShopper.x - pose.shopper.x) < 1e-5 &&
      Math.abs(liveShopper.y - pose.shopper.y) < 1e-5 &&
      Math.abs(liveTender.x - pose.tenderX) < 1e-5 &&
      Math.abs(liveTender.y - pose.tenderY) < 1e-5,
  );
  const tenderMatch = markup.match(
    /data-tender="[^"]*"[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\)"/,
  );
  assert.ok(tenderMatch);
  assert.ok(
    Math.abs(Number(tenderMatch[1]) - liveTender.x) < 1e-5 &&
      Math.abs(Number(tenderMatch[2]) - liveTender.y) < 1e-5,
  );
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  _assertLiveMarketAgreement(input, source, frame, markup);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const activeText = _getLiveSlotText(input, slot, frame);
    const measured = getStockTextLayoutFromSlot({
      ...slot,
      text: activeText,
      envelopeTexts: undefined,
    });
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup, _getLocalSlotPose(slot));
  });
}

test("household market painted SVG spans match preflight across shopping, tender travel, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [43, 114, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("household market admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("household market rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    scenarioCaption: "Fictional choice 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "scenarioCaption" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const classicTheme = fixtures.theme("arial");
  assert.equal(
    fixtures.report(preset, missingGlyphInput, classicTheme).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classicTheme, 150);
  });
});
