/** Travel Time Network Frontier checked SVG paint and timeline parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTravelFrontierTimelineFromTheme } from "../presets/TravelTimeNetworkFrontier/TravelTimeNetworkFrontierTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/TravelTimeNetworkFrontier/TravelTimeNetworkFrontier.schema";

const preset = "travel-time-network-frontier";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertLiveFrameParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getTravelFrontierTimelineFromTheme(input, resolved)[frame];
  const liveTime =
    input.budgetMinutes *
    motion.ramp(frame, 46, motion.scale(64), motion.travel.easing);
  assert.ok(Math.abs(liveTime - pose.time) < 1e-5);
  input.roads.forEach((_road, index) => {
    const liveOpacity = motion.ramp(
      frame,
      13 + index * motion.stagger.list,
      motion.hero,
      motion.reveal.easing,
    );
    assert.ok(Math.abs(liveOpacity - pose.roadOpacity[index]) < 1e-5);
  });
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("travel frontier painted SVG spans match preflight with costs shown and hidden", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const hiddenCostsInput = stockContracts[preset].fixtures[3].input;
  [defaultInput, hiddenCostsInput].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [20, 68, 150].forEach((frame) => {
      _assertLiveFrameParity(input, source, frame);
    });
  });
  const hiddenMarkup = fixtures.render(preset, hiddenCostsInput, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="nodes\.\d+\.cost"/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="roads\.\d+\.id"/);
});

test("travel frontier admits and paints all twelve primary face and weight instances", () => {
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
      _assertLiveFrameParity(input, source, 68);
      _assertLiveFrameParity(input, source, 150);
    });
  });
});

test("travel frontier rejects missing glyphs on curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    modeLabel: "Walking network 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "modeLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const classic = fixtures.theme("arial");
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});
