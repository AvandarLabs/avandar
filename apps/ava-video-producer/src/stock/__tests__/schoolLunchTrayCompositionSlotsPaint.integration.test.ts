/** School Lunch Tray Composition checked SVG paint parity across poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getSchoolLunchTimelineFromTheme } from "../presets/SchoolLunchTrayComposition/SchoolLunchTrayCompositionTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SchoolLunchTrayComposition/SchoolLunchTrayComposition.schema";

const preset = "school-lunch-tray-composition";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLocalSlotPose(
  slot: Readonly<TextSlot>,
): { x: number; y: number } | undefined {
  if (/^plannedComponents\.\d+\.index$/.test(slot.slotId)) {
    return { x: 28, y: 79 };
  }
  if (/^plannedComponents\.\d+\.label$/.test(slot.slotId)) {
    return { x: 48, y: 69 };
  }
  if (/^learners\.\d+\.label$/.test(slot.slotId)) {
    return { x: 0, y: 122 };
  }
  if (/^trays\.\d+\.compartments\.\d+\.label$/.test(slot.slotId)) {
    return { x: -34, y: 14 };
  }
  if (/^trays\.\d+\.compartments\.\d+\.index$/.test(slot.slotId)) {
    return { x: 10, y: 39 };
  }
  return undefined;
}

function _assertLiveTrayAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
  markup: string,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getSchoolLunchTimelineFromTheme(input, theme)[frame];
  const progress = motion.ramp(
    frame,
    88,
    motion.scale(20),
    motion.travel.easing,
  );
  const liveTrayY = 244 + (220 - 244) * progress;
  assert.ok(Math.abs(liveTrayY - pose.trayY) < 1e-5);
  const trayMatch = markup.match(
    /data-tray-for="[^"]*" transform="translate\(0 ([-\d.]+)\)"/,
  );
  assert.ok(trayMatch);
  assert.ok(Math.abs(Number(trayMatch[1]) - liveTrayY) < 1e-5);
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  _assertLiveTrayAgreement(input, source, frame, markup);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup, _getLocalSlotPose(slot));
  });
}

test("school lunch painted SVG spans match preflight across serving, travel, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 96, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("school lunch admits and paints all twelve primary face and weight instances", () => {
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

test("school lunch rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    caption: "Meal plan 界",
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
