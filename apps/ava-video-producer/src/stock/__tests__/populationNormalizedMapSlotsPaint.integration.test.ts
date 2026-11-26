/** Population Normalized Map checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getPopulationRateFromCounts } from "../presets/PopulationNormalizedMap/getPopulationRateFromCounts";
import { PopulationCheckedLabel } from "../presets/PopulationNormalizedMap/PopulationCheckedLabel";
import { getPopulationTimelineFromTheme } from "../presets/PopulationNormalizedMap/PopulationNormalizedMapTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/PopulationNormalizedMap/PopulationNormalizedMap.schema";

const preset = "population-normalized-map";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotPaintedAtFrame(
  input: Readonly<Input>,
  slotId: string,
  frame: number,
): boolean {
  if (slotId === "rateBase.normalized") {
    return frame >= 72;
  }
  if (/^zones\.\d+\.records$/.test(slotId)) {
    return input.keepFractionsVisible || frame < 108;
  }
  return true;
}

function _getLiveText(
  input: Readonly<Input>,
  slotId: string,
  frame: number,
): string | undefined {
  const isNormalized = frame >= 72;
  if (slotId === "copy.legend") {
    return isNormalized ? input.copy.normalizedLegend : input.copy.countLegend;
  }
  if (slotId === "colorDomains.range") {
    const maximum = isNormalized
      ? input.colorDomains.normalizedMaximum
      : input.colorDomains.countMaximum;
    return `0 – ${maximum}`;
  }
  const match = slotId.match(/^zones\.(\d+)\.value$/);
  if (!match) {
    return undefined;
  }
  const zone = input.zones[Number(match[1])];
  const rate = getPopulationRateFromCounts({
    ...zone,
    rateBase: input.rateBase,
  });
  return String(isNormalized ? rate : zone.records);
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getPopulationTimelineFromTheme(resolved)[frame];
  const liveLift =
    32 *
    motion.ramp(frame, 36, motion.scale(36), motion.travel.easing) *
    (1 - motion.ramp(frame, 72, motion.scale(36), motion.travel.easing));
  assert.ok(Math.abs(liveLift - pose.lift) < 1e-5);
  fixtures
    .slots(preset, input, source)
    .filter((slot) => {
      return _isSlotPaintedAtFrame(input, slot.slotId, frame);
    })
    .forEach((slot) => {
      const liveText = _getLiveText(input, slot.slotId, frame);
      const effectiveSlot = liveText ? { ...slot, text: liveText } : slot;
      const measured = getStockTextLayoutFromSlot(effectiveSlot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
}

test("population normalized map painted SVG spans match preflight across count, lifted, and normalized frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[2].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 54, 72, 90, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("population normalized map admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 18);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("population normalized map rejects missing glyphs under curated faces while keeping Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphInput: Input = {
    ...base,
    periodLabel: "Observation 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "periodLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});

test("PopulationCheckedLabel throws in isolation via renderDirect and rejects mismatched live text", () => {
  const source = fixtures.theme("inter");
  const base = stockContracts[preset].defaultInput;
  const failingLast: Input = {
    ...base,
    periodLabel: "Period 界",
  };
  const report = fixtures.report(preset, failingLast, source);
  assert.deepEqual(
    report.issues.map((issue) => {
      return issue.slotId;
    }),
    ["periodLabel"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, failingLast, source, 150);
  }, /periodLabel/);
  const slots = fixtures.slots(preset, base, source);
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(
          StockTextSlotsContext.Provider,
          { value: slots },
          createElement(
            "svg",
            null,
            createElement(PopulationCheckedLabel, {
              slotId: "copy.legend",
              text: "Undeclared legend",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
