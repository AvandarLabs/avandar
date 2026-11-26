/** Vaccination Session Balance checked SVG paint and timeline parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getSessionTimelineFromTheme } from "../presets/VaccinationSessionBalance/VaccinationSessionBalanceTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/VaccinationSessionBalance/VaccinationSessionBalance.schema";

const preset = "vaccination-session-balance";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertLiveFrameParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getSessionTimelineFromTheme(input, resolved)[frame];
  const lidT = motion.ramp(frame, 16, motion.scale(20), motion.entrance.easing);
  const liveLidX = Motion.mix({ t: lidT, from: 245, to: 200 });
  const liveLidY = Motion.mix({ t: lidT, from: 195, to: 155 });
  assert.ok(Math.abs(liveLidX - pose.lidX) < 1e-5);
  assert.ok(Math.abs(liveLidY - pose.lidY) < 1e-5);
  assert.equal(motion.reveal(frame, 112) > 0, pose.totalsVisible);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("vaccination session painted SVG spans match preflight with totals shown and hidden", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const hiddenTotalsInput = stockContracts[preset].fixtures[4].input;
  [defaultInput, hiddenTotalsInput].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [24, 80, 150].forEach((frame) => {
      _assertLiveFrameParity(input, source, frame);
    });
  });
  const hiddenMarkup = fixtures.render(preset, hiddenTotalsInput, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="totals\.equation"/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="totals\.people"/);
});

test("vaccination session admits and paints all twelve primary face and weight instances", () => {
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
      _assertLiveFrameParity(input, source, 80);
      _assertLiveFrameParity(input, source, 150);
    });
  });
});

test("vaccination session rejects missing glyphs on curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    sceneLabel: "Session balance 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "sceneLabel" &&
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
