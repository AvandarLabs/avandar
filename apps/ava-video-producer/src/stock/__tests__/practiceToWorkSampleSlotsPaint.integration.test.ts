/** Practice To Work Sample checked SVG paint parity across moving poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getPracticeTimelineFromTheme } from "../presets/PracticeToWorkSample/PracticeToWorkSampleTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PracticeToWorkSample/PracticeToWorkSample.schema";

const preset = "practice-to-work-sample";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotMountedAtFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slotId: string,
  frame: number,
): boolean {
  const theme = makeResolvedVideoThemeFromSource(source);
  const pose = getPracticeTimelineFromTheme(input, theme)[frame];
  if (slotId === "workpieces.practiceLabel") {
    return pose.practiceMounted;
  }
  if (slotId === "measurements.practice") {
    return pose.practiceMounted && pose.practiceProgress > 0;
  }
  if (slotId === "measurements.application") {
    return pose.applicationProgress > 0;
  }
  return true;
}

function _getLiveSlotPose(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): { x: number; y: number } | undefined {
  if (
    slot.slotId === "measurements.practice" ||
    slot.slotId === "measurements.application"
  ) {
    return { x: 30, y: 95 };
  }
  if (slot.slotId !== "learnerLabel") {
    return undefined;
  }
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getPracticeTimelineFromTheme(input, theme)[frame];
  const transfer = motion.ramp(
    frame,
    56,
    motion.scale(22),
    motion.travel.easing,
  );
  const liveLearnerX = 330 + (550 - 330) * transfer;
  const livePracticeX = 370 + (100 - 370) * transfer;
  const livePracticeY = 270 + (320 - 270) * transfer;
  assert.ok(
    Math.abs(liveLearnerX - pose.learnerX) < 1e-5 &&
      Math.abs(livePracticeX - pose.practiceX) < 1e-5 &&
      Math.abs(livePracticeY - pose.practiceY) < 1e-5,
  );
  return { x: liveLearnerX, y: 188 };
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (!_isSlotMountedAtFrame(input, source, slot.slotId, frame)) {
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getLiveSlotPose(input, source, slot, frame),
    );
  });
}

test("practice to work sample painted SVG spans match preflight across practice, transfer, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const cardInput = stockContracts[preset].fixtures[1].input;
  const retainedCard: Input = { ...cardInput, showFirstArtifactAtHold: true };
  [cardInput, retainedCard].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 40, 68, 100, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("practice to work sample admits and paints all twelve primary face and weight instances", () => {
  const input: Input = {
    ...stockContracts[preset].fixtures[1].input,
    showFirstArtifactAtHold: true,
  };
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

test("practice to work sample rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].fixtures[1].input,
    caption: "Practice 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "caption" && issue.reason === "unsupported-sequence"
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
