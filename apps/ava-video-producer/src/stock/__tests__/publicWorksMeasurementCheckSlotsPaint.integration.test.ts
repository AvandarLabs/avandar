/** Public Works Measurement Check checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { MeasurementCheckedLabel } from "../presets/PublicWorksMeasurementCheck/MeasurementCheckedLabel";
import { getPublicWorksTimelineFromTheme } from "../presets/PublicWorksMeasurementCheck/PublicWorksMeasurementCheckTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/PublicWorksMeasurementCheck/PublicWorksMeasurementCheck.schema";

const preset = "public-works-measurement-check";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createClearInput(base: Readonly<Input>): Input {
  return {
    ...base,
    observers: [
      { ...base.observers[0], label: "" },
      { ...base.observers[1], label: "" },
    ],
  };
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getPublicWorksTimelineFromTheme(input, resolved)[frame];
  const liveEndX =
    200 +
    input.observation.length *
      65 *
      motion.ramp(frame, 36, motion.scale(72), motion.travel.easing);
  const liveDifference = motion.reveal(frame, 108);
  assert.ok(Math.abs(liveEndX - pose.endX) < 1e-3);
  assert.ok(Math.abs(liveDifference - pose.differenceOpacity) < 1e-5);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("public works measurement check painted SVG spans and pure timeline match live motion", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    _createClearInput(stockContracts[preset].defaultInput),
    stockContracts[preset].fixtures[1].input,
    _createClearInput(stockContracts[preset].fixtures[3].input),
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [20, 60, 108, 120, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("public works measurement check admits and paints all twelve primary face and weight instances", () => {
  const input = _createClearInput(stockContracts[preset].defaultInput);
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

test("public works measurement check rejects missing glyphs under curated faces while keeping Classic", () => {
  const base = _createClearInput(stockContracts[preset].defaultInput);
  const missingGlyphInput: Input = {
    ...base,
    labels: { ...base.labels, example: "Measurement 界" },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "labels.example" &&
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

test("MeasurementCheckedLabel throws in isolation via renderDirect and rejects mismatched live text", () => {
  const source = fixtures.theme("inter");
  const base = _createClearInput(stockContracts[preset].defaultInput);
  const failingDiff: Input = {
    ...base,
    labels: { ...base.labels, difference: "Difference 界" },
  };
  const report = fixtures.report(preset, failingDiff, source);
  assert.deepEqual(
    report.issues.map((issue) => {
      return issue.slotId;
    }),
    ["labels.difference"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, failingDiff, source, 150);
  }, /labels\.difference/);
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
            createElement(MeasurementCheckedLabel, {
              slotId: "labels.difference",
              text: "Drifted copy",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
