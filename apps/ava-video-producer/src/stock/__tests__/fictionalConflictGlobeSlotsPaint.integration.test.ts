/** Fictional Conflict Globe checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getGlobeTimelineFromTheme } from "../presets/FictionalConflictGlobe/FictionalConflictGlobeTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/FictionalConflictGlobe/FictionalConflictGlobe.schema";

const preset = "fictional-conflict-globe";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getGlobeTimelineFromTheme(input, resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const sweep =
    ((input.longitudeSweep.end - input.longitudeSweep.start + 540) % 360) - 180;
  const liveLongitude = Motion.mix({
    t: motion.ramp(frame, 24, motion.scale(84), motion.travel.easing),
    from: input.longitudeSweep.start,
    to: input.longitudeSweep.start + sweep,
  });
  assert.ok(Math.abs(liveLongitude - pose.longitude) < 1e-5);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("fictional conflict globe painted SVG spans match preflight and live sweep across frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
    stockContracts[preset].fixtures[4].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 60, 108, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("fictional conflict globe admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 60);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("fictional conflict globe rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    scenarioCaption: "Scenario 界",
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
