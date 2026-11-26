/** Convoy Route Detour checked SVG paint parity across journey poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getConvoyJourneyFromInputAndFrame } from "../presets/ConvoyRouteDetour/getConvoyJourneyFromInputAndFrame";
import { getConvoyTimelineFromTheme } from "../presets/ConvoyRouteDetour/getConvoyRouteDetourTextSlots/getConvoyTimelineFromTheme";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ConvoyRouteDetour/ConvoyRouteDetour.schema";

const preset = "convoy-route-detour";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertTimelineParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getConvoyTimelineFromTheme(input, theme)[frame];
  const live = getConvoyJourneyFromInputAndFrame({ frame, input, motion });
  assert.ok(
    Math.abs(live.x - pose.vehicleX) < 1e-3 &&
      Math.abs(live.y - pose.vehicleY) < 1e-3 &&
      Math.abs(live.heading - pose.heading) < 1e-3,
  );
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertTimelineParity(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("convoy route detour painted SVG spans match preflight across approach, reverse, detour, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[8].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 36, 68, 75, 100, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("convoy route detour admits and paints all twelve primary face and weight instances", () => {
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

test("convoy route detour rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    scenarioCaption: "Route 界",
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
