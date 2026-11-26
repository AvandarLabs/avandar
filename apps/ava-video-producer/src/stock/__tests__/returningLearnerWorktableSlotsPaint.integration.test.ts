/** Returning Learner Worktable checked SVG paint parity across live poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getReturnSceneFromFrame } from "../presets/ReturningLearnerWorktable/getReturnSceneFromFrame";
import { getReturningTimelineFromTheme } from "../presets/ReturningLearnerWorktable/ReturningLearnerWorktableTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ReturningLearnerWorktable/ReturningLearnerWorktable.schema";

const preset = "returning-learner-worktable";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveSlotText(
  input: Readonly<Input>,
  slot: Readonly<TextSlot>,
  frame: number,
): string {
  if (slot.slotId !== "periodLabels") {
    return slot.text;
  }
  return frame < 36
    ? input.periodLabels.before
    : frame < 72
      ? input.periodLabels.interruption
      : input.periodLabels.return;
}

function _getLiveSlotPose(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): { x: number; y: number } | undefined {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const liveScene = getReturnSceneFromFrame({
    frame,
    numActivities: input.returnActivities.length,
    motion,
  });
  const purePose = getReturningTimelineFromTheme(input, theme)[frame];
  assert.ok(
    Math.abs(liveScene.portfolioOffset - purePose.portfolioOffset) < 1e-3 &&
      Math.abs(liveScene.teacherX - purePose.teacherX) < 1e-3,
  );
  if (slot.slotId === "people.learner") {
    return { x: 170 + liveScene.portfolioOffset, y: 193 };
  }
  if (slot.slotId === "people.teacher") {
    return { x: liveScene.teacherX, y: 425 };
  }
  if (/^priorWork\.\d+\.sampleNumber$/.test(slot.slotId)) {
    return { x: 0, y: -34 };
  }
  if (/^returnActivities\.\d+\.paperNumber$/.test(slot.slotId)) {
    return { x: 0, y: 19 };
  }
  return undefined;
}

function _isSlotMountedAtFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): boolean {
  const match = slot.slotId.match(
    /^returnActivities\.(\d+)\.(number|label|kindLabel)$/,
  );
  if (!match) {
    return true;
  }
  const theme = makeResolvedVideoThemeFromSource(source);
  const pose = getReturningTimelineFromTheme(input, theme)[frame];
  return pose.activityProgress[Number(match[1])] === 1;
}

function _extractSlotIds(markup: string): string[] {
  return [...markup.matchAll(/data-text-slot="([^"]+)"/g)].map((match) => {
    return match[1];
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const mountedSlots = fixtures.slots(preset, input, source).filter((slot) => {
    return _isSlotMountedAtFrame(input, source, slot, frame);
  });
  assert.equal(new Set(_extractSlotIds(markup)).size, mountedSlots.length);
  mountedSlots.forEach((slot) => {
    const activeText = _getLiveSlotText(input, slot, frame);
    const measured = getStockTextLayoutFromSlot({ ...slot, text: activeText });
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getLiveSlotPose(input, source, slot, frame),
    );
  });
}

test("returning learner worktable painted SVG spans match preflight across before, away, and return poses", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 60, 100, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("returning learner worktable admits and paints all twelve primary face and weight instances", () => {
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

test("returning learner worktable rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    caption: "Return session 界",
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
  const classicTheme = fixtures.classic();
  assert.equal(
    fixtures.report(preset, missingGlyphInput, classicTheme).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classicTheme, 150);
  });
});
