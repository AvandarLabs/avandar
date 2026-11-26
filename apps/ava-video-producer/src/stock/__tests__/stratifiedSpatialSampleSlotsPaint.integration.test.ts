/** Stratified Spatial Sample checked SVG paint parity for keys and counts. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getStratifiedTimelineFromTheme } from "../presets/StratifiedSpatialSample/StratifiedSpatialSampleTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/StratifiedSpatialSample/StratifiedSpatialSample.schema";

const preset = "stratified-spatial-sample";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveSlotText(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): string {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getStratifiedTimelineFromTheme(input, theme)[frame];
  const liveLift =
    14 * motion.ramp(frame, 36, motion.scale(72), motion.travel.easing);
  assert.ok(Math.abs(liveLift - pose.selectedLift) < 1e-5);
  const totals = [
    input.selectedSiteIds.length,
    input.sites.length,
    input.sites.length - input.selectedSiteIds.length,
  ];
  const countIndex = [
    "counts.selected",
    "counts.eligible",
    "counts.unsampled",
  ].indexOf(slot.slotId);
  if (countIndex < 0) {
    return slot.text;
  }
  const countAt = 108 + countIndex * motion.stagger.list;
  const liveCount = motion.count(
    frame,
    countAt,
    totals[countIndex],
    motion.scale(28),
  );
  const liveOpacity = motion.ramp(
    frame,
    countAt,
    motion.panel,
    motion.reveal.easing,
  );
  assert.equal(liveCount, pose.displayedCounts[countIndex]);
  assert.ok(Math.abs(liveOpacity - pose.countOpacities[countIndex]) < 1e-5);
  return String(liveCount);
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const activeText = _getLiveSlotText(input, source, slot, frame);
    const measured = getStockTextLayoutFromSlot({ ...slot, text: activeText });
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("stratified spatial sample painted SVG spans match preflight across raw keys, wrapped labels, and animated counts", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 72, 116, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    stockContracts[preset].defaultInput,
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="sites\.1\.label"/);
});

test("stratified spatial sample admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 116);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("stratified spatial sample rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphInput: Input = {
    ...base,
    copy: { ...base.copy, context: "Sampling plan 界" },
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
