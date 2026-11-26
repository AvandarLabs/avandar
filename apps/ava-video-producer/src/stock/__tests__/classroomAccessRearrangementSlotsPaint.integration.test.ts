/** Classroom Access checked SVG paint parity across moving learner poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getClassroomTimelineFromTheme } from "../presets/ClassroomAccessRearrangement/ClassroomAccessRearrangementTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ClassroomAccessRearrangement/ClassroomAccessRearrangement.schema";

const preset = "classroom-access-rearrangement";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotMountedAtFrame(slotId: string, frame: number): boolean {
  if (
    slotId === "phaseLabels.before" ||
    slotId === "activity.boardText.before"
  ) {
    return frame < 72;
  }
  if (slotId === "phaseLabels.after" || slotId === "activity.boardText.after") {
    return frame >= 72;
  }
  return true;
}

function _getLocalSlotPose(
  slot: Readonly<TextSlot>,
): { x: number; y: number } | undefined {
  return /^learners\.\d+\.key$/.test(slot.slotId)
    ? { x: -25, y: -19 }
    : undefined;
}

function _assertLiveLearnerAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
  markup: string,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getClassroomTimelineFromTheme(input, theme)[frame];
  const rendered = [
    ...markup.matchAll(
      /data-classroom-learner="([^"]*)"[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\)"/g,
    ),
  ];
  const rise = motion.ramp(frame, 36, motion.scale(24), motion.travel.easing);
  const move = motion.ramp(frame, 88, motion.whip, motion.travel.easing);
  const seatedY = 250 + (225 - 250) * rise;
  const liveX0 = 110 + (210 - 110) * move;
  const liveY0 = seatedY + (280 - seatedY) * move;
  if (input.resolvedLayout === "shared-circle") {
    assert.ok(
      Math.abs(liveX0 - pose.learners[0].x) < 1e-5 &&
        Math.abs(liveY0 - pose.learners[0].y) < 1e-5,
    );
  }
  input.learners.forEach((learner, index) => {
    const match = rendered.find((candidate) => {
      return candidate[1] === learner.id;
    });
    assert.ok(match);
    assert.ok(
      Math.abs(Number(match[2]) - pose.learners[index].x) < 1e-5 &&
        Math.abs(Number(match[3]) - pose.learners[index].y) < 1e-5,
    );
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  _assertLiveLearnerAgreement(input, source, frame, markup);
  fixtures
    .slots(preset, input, source)
    .filter((slot) => {
      return _isSlotMountedAtFrame(slot.slotId, frame);
    })
    .forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(
        measured.value,
        markup,
        _getLocalSlotPose(slot),
      );
    });
}

test("classroom access painted SVG spans match preflight across before, travel, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 92, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("classroom access admits and paints all twelve primary face and weight instances", () => {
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

test("classroom access rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    caption: "Access changes 界",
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
