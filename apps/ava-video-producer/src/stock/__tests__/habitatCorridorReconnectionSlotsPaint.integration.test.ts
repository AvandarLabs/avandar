/** Habitat Corridor Reconnection checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getHabitatTimelineFromTheme } from "../presets/HabitatCorridorReconnection/HabitatCorridorReconnectionTextGeometry";
import { makeCorridorRouteFromInputAndFrame } from "../presets/HabitatCorridorReconnection/makeCorridorRouteFromInputAndFrame";
import { getRoutePointFromProgress } from "../primitives/RoutePath/getRoutePointFromProgress";
import { STOCK_TEXT_CANVAS } from "../primitives/stockTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/HabitatCorridorReconnection/HabitatCorridorReconnection.schema";

const preset = "habitat-corridor-reconnection";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertLiveTimelineAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getHabitatTimelineFromTheme(input, resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const liveHandX = Motion.mix({
    t: motion.ramp(frame, 28, motion.whip, motion.travel.easing),
    from: 449,
    to: 480,
  });
  const liveRoute = makeCorridorRouteFromInputAndFrame({
    input,
    frame,
    motion,
  });
  const liveMarker = getRoutePointFromProgress({
    points: liveRoute.points.map((point) => {
      return {
        x: point.x / STOCK_TEXT_CANVAS.width,
        y: point.y / STOCK_TEXT_CANVAS.width,
      };
    }),
    progress: motion.ramp(frame, 82, motion.scale(26), motion.travel.easing),
  });
  assert.ok(Math.abs(liveHandX - pose.handX) < 1e-5);
  assert.ok(Math.abs(liveRoute.points[2].y - pose.raisedY) < 1e-5);
  assert.ok(
    Math.abs(liveMarker.x * STOCK_TEXT_CANVAS.width - pose.markerX) < 1e-5,
  );
  assert.ok(
    Math.abs(liveMarker.y * STOCK_TEXT_CANVAS.width - pose.markerY) < 1e-5,
  );
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertLiveTimelineAgreement(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("habitat corridor reconnection painted SVG spans match preflight across phases", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [32, 68, 95, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("habitat corridor reconnection admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 68);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("habitat corridor reconnection rejects missing glyphs on curated faces while admitting Classic", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    corridor: {
      ...stockContracts[preset].defaultInput.corridor,
      label: "Corridor 界",
    },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "corridor.label" &&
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
