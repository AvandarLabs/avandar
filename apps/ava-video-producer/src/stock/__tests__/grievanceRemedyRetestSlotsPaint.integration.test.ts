/** Grievance Remedy Retest checked SVG paint parity across phases and faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getGrievanceTimelineFromTheme } from "../presets/GrievanceRemedyRetest/GrievanceRemedyRetestTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/GrievanceRemedyRetest/GrievanceRemedyRetest.schema";

const preset = "grievance-remedy-retest";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotPaintedAtFrame(
  input: Readonly<Input>,
  slotId: string,
  frame: number,
): boolean {
  if (slotId === "labels.repair") {
    return frame >= 78;
  }
  if (slotId === "labels.test") {
    return frame >= 88 && input.testResults.after !== "not-tested";
  }
  if (slotId === "labels.pending") {
    return frame < 120 || input.participantResponse === "pending";
  }
  if (slotId === "labels.accepted" || slotId === "labels.notAccepted") {
    return frame >= 120;
  }
  return true;
}

function _assertLiveTimelineAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getGrievanceTimelineFromTheme(input, resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const liveFunctioning =
    input.testResults.after === "functioning"
      ? motion.ramp(frame, 98, motion.scale(10))
      : 0;
  const liveReplacement = motion.ramp(frame, 56, motion.scale(22));
  const liveComplaint = motion.ramp(frame, 32, motion.scale(10));
  const liveReach =
    frame >= 88 && frame <= 108 && input.testResults.after !== "not-tested"
      ? motion.ramp(frame, 88, motion.whip)
      : motion.ramp(frame, 10, motion.scale(10));
  assert.ok(Math.abs(liveFunctioning - pose.functioning) < 1e-5);
  assert.ok(Math.abs(liveReplacement - pose.replacement) < 1e-5);
  assert.ok(Math.abs(liveComplaint - pose.complaint) < 1e-5);
  assert.ok(Math.abs(liveReach - pose.reach) < 1e-5);
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertLiveTimelineAgreement(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures
    .slots(preset, input, source)
    .filter((slot) => {
      return _isSlotPaintedAtFrame(input, slot.slotId, frame);
    })
    .forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
}

test("grievance remedy retest painted SVG spans match preflight across all phases", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [20, 37, 67, 80, 104, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("grievance remedy retest admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 37);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("grievance remedy retest rejects missing glyphs on curated faces while admitting Classic", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    object: { kind: "locker-latch", label: "Locker 界" },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "object.label" &&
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
