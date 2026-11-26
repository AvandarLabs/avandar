/** Shared Experiment checked SVG paint parity across moving flag poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getSharedExperimentTargetX,
  getSharedExperimentTimelineFromTheme,
} from "../presets/SharedExperimentPredictions/SharedExperimentPredictionsTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SharedExperimentPredictions/SharedExperimentPredictions.schema";

const preset = "shared-experiment-predictions";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotMountedAtFrame(slotId: string, frame: number): boolean {
  if (
    slotId === "labels.observation" ||
    slotId === "observation.value" ||
    /^learners\.\d+\.difference$/.test(slotId)
  ) {
    return frame >= 108;
  }
  const flagMatch = slotId.match(/^learners\.(\d+)\.flag$/);
  if (flagMatch) {
    return frame >= 36 + Number(flagMatch[1]) * 6;
  }
  return true;
}

function _getLocalSlotPose(
  slot: Readonly<TextSlot>,
): { x: number; y: number } | undefined {
  return /^learners\.\d+\.flag$/.test(slot.slotId)
    ? { x: 13, y: -9 }
    : undefined;
}

function _assertLiveFlagAgreement(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
  markup: string,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getSharedExperimentTimelineFromTheme(input, theme)[frame];
  const flags = [
    ...markup.matchAll(
      /data-prediction-id="([^"]*)"[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\)"/g,
    ),
  ];
  input.learners.forEach((learner, index) => {
    if (frame < 36 + index * 6) {
      return;
    }
    const targetX = getSharedExperimentTargetX(
      learner.predictionDistance,
      input.track.maximum,
    );
    const progress = motion.ramp(
      frame,
      36 + index * motion.scaleStagger(6),
      motion.scale(12),
      motion.travel.easing,
    );
    const liveX = 450 + (targetX - 450) * progress;
    assert.ok(Math.abs(liveX - pose.flagXs[index]) < 1e-5);
    const rendered = flags.find((match) => {
      return match[1] === learner.id;
    });
    assert.ok(rendered);
    assert.ok(Math.abs(Number(rendered[2]) - liveX) < 1e-5);
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  _assertLiveFlagAgreement(input, source, frame, markup);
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

test("shared experiment painted SVG spans match preflight across flag travel, roll, and hold frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [42, 92, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("shared experiment admits and paints all twelve primary face and weight instances", () => {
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

test("shared experiment rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    caption: "Tabletop roll 界",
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
