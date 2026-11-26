/** Shared Reading Circles checked SVG paint parity across live poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getReadingGeometryFromInput } from "../presets/SharedReadingCircles/getReadingGeometryFromInput";
import { getReadingLearnerFromInput } from "../presets/SharedReadingCircles/getReadingLearnerFromInput";
import { getReadingTimelineFromTheme } from "../presets/SharedReadingCircles/SharedReadingCirclesTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SocialSectorLearningFixtures as fixtures } from "./SocialSectorLearningFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SharedReadingCircles/SharedReadingCircles.schema";

const preset = "shared-reading-circles";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertTimelineParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pure = getReadingTimelineFromTheme(input, theme)[frame];
  input.readingGroups.forEach((_group, groupIndex) => {
    const liveBook = getReadingGeometryFromInput({
      input,
      frame,
      groupIndex,
      motion,
    });
    assert.ok(
      Math.abs(liveBook.bookX - pure.books[groupIndex].bookX) < 1e-3 &&
        Math.abs(liveBook.bookY - pure.books[groupIndex].bookY) < 1e-3,
    );
  });
  input.learners.forEach((learner, index) => {
    const liveLearner = getReadingLearnerFromInput({
      input,
      learner,
      frame,
      motion,
    });
    assert.ok(
      Math.abs(liveLearner.x - pure.learners[index].x) < 1e-3 &&
        Math.abs(liveLearner.y - pure.learners[index].y) < 1e-3,
    );
  });
}

function _isSlotMountedAtFrame(
  input: Readonly<Input>,
  slot: Readonly<TextSlot>,
  frame: number,
): boolean {
  if (/^readingGroups\.\d+\.groupCount$/.test(slot.slotId)) {
    return input.startingShelf === "front" || frame >= 118;
  }
  if (/^readingGroups\.\d+\.pageLabel$/.test(slot.slotId)) {
    return frame >= (input.startingShelf === "side" ? 118 : 108);
  }
  return true;
}

function _getLiveSlotPose(
  slot: Readonly<TextSlot>,
): { x: number; y: number } | undefined {
  if (/^readingGroups\.\d+\.bookKey$/.test(slot.slotId)) {
    return { x: 0, y: 4 };
  }
  if (/^learners\.\d+\.badge$/.test(slot.slotId)) {
    return { x: 21, y: 0 };
  }
  return undefined;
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
  _assertTimelineParity(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  const mountedSlots = fixtures.slots(preset, input, source).filter((slot) => {
    return _isSlotMountedAtFrame(input, slot, frame);
  });
  assert.equal(new Set(_extractSlotIds(markup)).size, mountedSlots.length);
  mountedSlots.forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup, _getLiveSlotPose(slot));
  });
}

test("shared reading circles painted SVG spans match preflight across front and side shelf travel", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 60, 120, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("shared reading circles admits and paints all twelve primary face and weight instances", () => {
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

test("shared reading circles rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    caption: "Reading arrangement 界",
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
