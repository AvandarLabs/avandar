/** Location Uncertainty Boundary checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getLocationTimelineFromTheme } from "../presets/LocationUncertaintyBoundary/LocationUncertaintyBoundaryTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/LocationUncertaintyBoundary/LocationUncertaintyBoundary.schema";

const preset = "location-uncertainty-boundary";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertLiveTimelineAgreement(
  source: VideoThemeSource,
  frame: number,
  markup: string,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getLocationTimelineFromTheme(resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const liveFootprint = motion.ramp(frame, 36, motion.scale(48));
  const liveLift = motion.ramp(frame, 60, motion.scale(36));
  const liveBracket = motion.ramp(frame, 72, motion.scale(36));
  assert.ok(Math.abs(liveFootprint - pose.footprintRamp) < 1e-5);
  assert.ok(Math.abs(liveLift - pose.lift) < 1e-5);
  assert.ok(Math.abs(liveBracket - pose.bracketRamp) < 1e-5);
  const liftMatch = markup.match(
    /data-possible-district="[^"]*" transform="translate\(0 ([^)]+)\)"/,
  );
  if (liftMatch) {
    assert.ok(Math.abs(Number(liftMatch[1]) - -8 * pose.lift) < 1e-5);
  }
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  _assertLiveTimelineAgreement(source, frame, markup);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("location uncertainty boundary painted SVG spans match preflight across animation phases", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 54, 78, 90, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("location uncertainty boundary admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 78);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("location uncertainty boundary rejects missing glyphs on curated faces while admitting Classic", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    copy: {
      ...stockContracts[preset].defaultInput.copy,
      context: "Bounds 界",
    },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "copy.context" &&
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
