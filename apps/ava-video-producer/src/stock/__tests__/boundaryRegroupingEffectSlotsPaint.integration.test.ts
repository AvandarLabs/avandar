/** Boundary Regrouping Effect checked SVG paint parity and motion sync. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getBoundaryTimelineFromTheme } from "../presets/BoundaryRegroupingEffect/BoundaryRegroupingEffectTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/BoundaryRegroupingEffect/BoundaryRegroupingEffect.schema";

const preset = "boundary-regrouping-effect";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertTimelineMatchesMotion(
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getBoundaryTimelineFromTheme(theme)[frame];
  const seam0Y = -28 * motion.ramp(frame, 36, motion.scale(36));
  const seam1Y = -28 * (1 - motion.ramp(frame, 72, motion.scale(36)));
  assert.ok(
    Math.abs(pose.seam0Y - seam0Y) < 1e-5 &&
      Math.abs(pose.seam1Y - seam1Y) < 1e-5,
    `frame ${frame}: expected (${seam0Y}, ${seam1Y}), got (${pose.seam0Y}, ${pose.seam1Y})`,
  );
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertTimelineMatchesMotion(source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  const activeGrouping = frame < 72 ? "groupings.0." : "groupings.1.";
  const inactiveGrouping = frame < 72 ? "groupings.1." : "groupings.0.";
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (slot.slotId.startsWith(inactiveGrouping)) {
      assert.doesNotMatch(
        markup,
        new RegExp(`data-text-slot="${slot.slotId.replaceAll(".", "\\.")}"`),
      );
      return;
    }
    if (
      slot.slotId.startsWith(activeGrouping) ||
      !slot.slotId.startsWith("groupings.")
    ) {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    }
  });
}

test("boundary regrouping painted SVG spans match preflight across partition frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 60, 90, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("boundary regrouping admits and paints all twelve primary face and weight instances", () => {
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

test("boundary regrouping rejects missing glyphs under curated faces while admitting Classic", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    copy: {
      ...stockContracts[preset].defaultInput.copy,
      context: "Schematic 界",
    },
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
