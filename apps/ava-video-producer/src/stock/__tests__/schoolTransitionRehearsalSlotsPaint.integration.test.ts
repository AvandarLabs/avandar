/** School Transition Rehearsal checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getRehearsalFromFrame } from "../presets/SchoolTransitionRehearsal/getRehearsalFromFrame";
import { getRehearsalTimelineFromTheme } from "../presets/SchoolTransitionRehearsal/SchoolTransitionRehearsalTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SchoolTransitionRehearsal/SchoolTransitionRehearsal.schema";

const preset = "school-transition-rehearsal";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    finalStepSupport: "alongside",
    showFootprints: true,
    stops: [{ ...base.stops[0], actionLabel: "Try" }, base.stops[1]],
  };
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const live = getRehearsalFromFrame({ frame, input, motion });
  const pose = getRehearsalTimelineFromTheme(input, resolved)[frame];
  assert.ok(Math.abs(live.learnerX - pose.learnerX) < 1e-5);
  assert.ok(Math.abs(live.companionX - pose.companionX) < 1e-5);
  assert.ok(Math.abs(live.doorWidth - pose.doorWidth) < 1e-5);
  assert.ok(Math.abs(live.touch - pose.touch) < 1e-5);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const liveX =
      slot.slotId === "stops.0.actionLabel"
        ? live.learnerX - 150
        : slot.slotId === "stops.1.actionLabel"
          ? live.learnerX + 10
          : slot.x;
    assertGeospatialSlotPaint(measured.value, markup, { x: liveX, y: slot.y });
  });
}

test("school-transition-rehearsal painted SVG spans and moving strip poses match preflight", () => {
  const source = fixtures.theme("figtreeStudio");
  const clearInput = _createClearInput();
  assert.equal(fixtures.report(preset, clearInput, source).ok, true);
  [12, 42, 60, 92, 150].forEach((frame) => {
    _assertPaintedFrame(clearInput, source, frame);
  });
  const hiddenStrip = fixtures.render(
    preset,
    { ...clearInput, showPracticeStrip: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenStrip, /data-text-slot="stops\.\d\.actionLabel"/);
});

test("school-transition-rehearsal admits and paints all twelve primary face and weight instances", () => {
  const clearInput = _createClearInput();
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      assert.equal(fixtures.report(preset, clearInput, source).ok, true);
      _assertPaintedFrame(clearInput, source, 42);
      _assertPaintedFrame(clearInput, source, 150);
    });
  });
});

test("school-transition-rehearsal rejects unsupported glyphs under curated faces while keeping Classic paint", () => {
  const missingGlyph: Input = {
    ..._createClearInput(),
    labels: { ..._createClearInput().labels, example: "Transition 界" },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyph, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "labels.example" &&
          issue.reason === "unsupported-sequence"
        );
      }),
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyph, source, 150);
    });
  });
  const classicTheme = fixtures.theme("arial");
  assert.equal(fixtures.report(preset, missingGlyph, classicTheme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyph, classicTheme, 150);
  });
});
