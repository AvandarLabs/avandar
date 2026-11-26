/** Environmental Observation Gaps checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getObservationTimelineFromTheme } from "../presets/EnvironmentalObservationGaps/EnvironmentalObservationGapsTextGeometry";
import { makeObservationLayoutFromInput } from "../presets/EnvironmentalObservationGaps/makeObservationLayoutFromInput";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/EnvironmentalObservationGaps/EnvironmentalObservationGaps.schema";

const preset = "environmental-observation-gaps";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    decision: { actorLabel: "area crew", actionLabel: "scan area" },
  };
}

function _patchDataTextShadow(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            textShadow: {
              soft: { offsetX: 0, offsetY: 2, blur: 4, alpha: 0.5 },
            },
          },
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.text",
                  textShadow: "$atomic.textShadow.soft",
                },
              },
            },
          },
        },
      },
    },
  });
}

function _isSlotPaintedAtFrame(
  input: Readonly<Input>,
  slotId: string,
  frame: number,
): boolean {
  const match = slotId.match(/^fieldChecks\.(\d+)\.badge$/);
  if (!match) {
    return true;
  }
  const key = Number(match[1]) + 1;
  const sortedIndex = makeObservationLayoutFromInput(input).checks.findIndex(
    (check) => {
      return check.key === key;
    },
  );
  return sortedIndex >= 0 && frame >= 70 + sortedIndex * 18;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getObservationTimelineFromTheme(input, resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const liveUnfold = motion.ramp(frame, 16, motion.hero, motion.travel.easing);
  const liveDeltaY = Motion.mix({ t: liveUnfold, from: 12, to: 0 });
  const liveLift = motion.ramp(
    frame,
    36,
    motion.scale(20),
    motion.travel.easing,
  );
  assert.ok(Math.abs(liveDeltaY - pose.deltaY) < 1e-5);
  assert.ok(Math.abs(liveLift - pose.lift) < 1e-5);
  fixtures
    .slots(preset, input, source)
    .filter((slot) => {
      return _isSlotPaintedAtFrame(input, slot.slotId, frame);
    })
    .forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
}

test("environmental observation gaps painted SVG spans match preflight and hidden toggles across frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const clear = _createClearInput();
  const clearMinimum: Input = {
    ...stockContracts[preset].fixtures[1].input,
    decision: clear.decision,
  };
  [clear, clearMinimum].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 48, 80, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("environmental observation gaps admits and paints all twelve primary face and weight instances", () => {
  const clear = _createClearInput();
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, clear, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(clear, source, 24);
      _assertPaintedFrame(clear, source, 150);
    });
  });
});

test("environmental observation gaps isolates CheckedLabel, CheckPoint, and FieldCheckRow throws", () => {
  const clear = _createClearInput();
  const source = fixtures.theme("figtreeStudio");
  const unitFail: Input = {
    ...clear,
    copy: { ...clear.copy, areaUnit: "ha 界" },
  };
  assert.throws(() => {
    return fixtures.renderDirect(preset, unitFail, source, 150);
  }, /coverage\.(observed|missing)Unit/);
  const shadowSource = _patchDataTextShadow();
  assert.throws(() => {
    return fixtures.renderDirect(preset, clear, shadowSource, 150);
  }, /fieldChecks\.0\.badge/);
  assert.throws(() => {
    return fixtures.renderDirect(preset, clear, shadowSource, 60);
  }, /fieldChecks\.0\.number/);
  const classicSource = fixtures.classic();
  assert.equal(fixtures.report(preset, unitFail, classicSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, unitFail, classicSource, 150);
  });
});
