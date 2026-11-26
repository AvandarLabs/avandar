/** Surveillance Reporting Backfill checked SVG paint and live pose parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getRecordPlacementsFromInputAndFrame } from "../presets/SurveillanceReportingBackfill/getRecordPlacementsFromInputAndFrame";
import { getBackfillTimelineFromTheme } from "../presets/SurveillanceReportingBackfill/SurveillanceReportingBackfillTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SurveillanceReportingBackfill/SurveillanceReportingBackfill.schema";

const preset = "surveillance-reporting-backfill";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertLiveFrameParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getBackfillTimelineFromTheme(input, resolved)[frame];
  const liveTabX = Motion.mix({
    t: motion.ramp(frame, 36, motion.scale(36), motion.entrance.easing),
    from: 60,
    to: 500,
  });
  assert.ok(Math.abs(liveTabX - pose.tabX) < 1e-5);
  const liveTokens = getRecordPlacementsFromInputAndFrame({
    input,
    frame,
    motion,
  });
  liveTokens.forEach((live, index) => {
    assert.ok(Math.abs(live.x - pose.tokens[index].x) < 1e-5);
    assert.ok(Math.abs(live.y - pose.tokens[index].y) < 1e-5);
  });
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const match = slot.slotId.match(/^tokens\.(\d+)\.key$/);
    const liveToken = match
      ? liveTokens.find((item) => {
          return item.key - 1 === Number(match[1]);
        })
      : undefined;
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      liveToken ? { x: liveToken.x - 9, y: liveToken.y } : undefined,
    );
  });
}

test("surveillance backfill painted SVG spans match preflight across static and traveling poses", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const hiddenOutlineInput = stockContracts[preset].fixtures[3].input;
  [defaultInput, hiddenOutlineInput].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [0, 54, 150].forEach((frame) => {
      _assertLiveFrameParity(input, source, frame);
    });
  });
  assert.doesNotMatch(
    fixtures.render(preset, hiddenOutlineInput, source, 150),
    /data-prior-outline=/,
  );
});

test("surveillance backfill admits and paints all twelve primary face and weight instances", () => {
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
      _assertLiveFrameParity(input, source, 54);
      _assertLiveFrameParity(input, source, 150);
    });
  });
});

test("surveillance backfill rejects missing glyphs on curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    copy: {
      ...stockContracts[preset].defaultInput.copy,
      context: "Backfill 界",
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
  const classic = fixtures.theme("arial");
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});
