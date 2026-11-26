/** Minimum Count Map Suppression SVG paint and timeline parity tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { makeCountCopyPositionFromFrame } from "../presets/MinimumCountMapSuppression/makeCountCopyPositionFromFrame";
import { getMinimumCountTimelineFromTheme } from "../presets/MinimumCountMapSuppression/MinimumCountMapSuppressionTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/MinimumCountMapSuppression/MinimumCountMapSuppression.schema";

const preset = "minimum-count-map-suppression";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getReleasedPose(
  source: VideoThemeSource,
  frame: number,
  slotId: string,
): Readonly<{ x: number; y: number }> | undefined {
  const match = slotId.match(/^cells\.(\d)\.public\.count$/);
  if (!match) {
    return undefined;
  }
  const resolved = makeResolvedVideoThemeFromSource(source);
  return makeCountCopyPositionFromFrame({
    frame,
    index: Number(match[1]),
    motion: makeVideoMotionFromTokens(resolved.semantic.motion),
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getReleasedPose(source, frame, slot.slotId),
    );
  });
}

test("minimum count map suppression pure timeline agrees with makeVideoMotionFromTokens within 1e-5", () => {
  const input = stockContracts[preset].defaultInput;
  [0.8, 1, 1.5].forEach((tempo) => {
    const source = fixtures.patchTheme({
      patch: {
        other: {
          video: {
            atomic: { tempo: { selected: tempo } },
            semantic: { motion: { tempo: "$atomic.tempo.selected" } },
          },
        },
      },
    });
    const resolved = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
    const timeline = getMinimumCountTimelineFromTheme(input, resolved);
    [0, 60, 106, 115, 121, 135, 150].forEach((frame) => {
      timeline[frame].releasedTokens.forEach((token) => {
        const rendered = makeCountCopyPositionFromFrame({
          frame,
          index: token.index,
          motion,
        });
        assert.ok(Math.abs(token.x - rendered.x) < 1e-5);
        assert.ok(Math.abs(token.y - rendered.y) < 1e-5);
      });
    });
  });
});

test("minimum count map suppression painted SVG spans match preflight across setup, travel, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, input, source).ok, true);
  [40, 121, 150].forEach((frame) => {
    _assertPaintedFrame(input, source, frame);
  });
});

test("minimum count map suppression admits and paints all twelve primary face and weight instances", () => {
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

test("minimum count map suppression rejects missing glyphs under curated faces while admitting Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphInput: Input = {
    ...base,
    copy: { ...base.copy, context: "Geography 界" },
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
