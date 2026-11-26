/** Parcel Setback Inset checked SVG paint parity across faces and motion. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { ParcelCheckedLabel } from "../presets/ParcelSetbackInset/ParcelCheckedLabel";
import { getParcelTimelineFromTheme } from "../presets/ParcelSetbackInset/ParcelSetbackInsetTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ParcelSetbackInset/ParcelSetbackInset.schema";

const preset = "parcel-setback-inset";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getParcelTimelineFromTheme(input, resolved)[frame];
  const liveProgress = motion.ramp(
    frame,
    36,
    motion.scale(48),
    motion.travel.easing,
  );
  const livePlacement = motion.ramp(
    frame,
    84,
    motion.scale(24),
    motion.travel.easing,
  );
  const liveOpacity = motion.ramp(frame, 78, motion.chip, motion.reveal.easing);
  assert.ok(Math.abs(liveProgress - pose.progress) < 1e-5);
  assert.ok(Math.abs(livePlacement - pose.placement) < 1e-5);
  assert.ok(Math.abs(liveOpacity - pose.footprintOpacity) < 1e-5);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("parcel setback inset painted SVG spans and pure timeline match live motion across phases", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[2].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 52, 80, 96, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("parcel setback inset admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 96);
    });
  });
});

test("parcel setback inset rejects missing glyphs under curated faces while keeping Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphInput: Input = {
    ...base,
    structure: { ...base.structure, label: "Demo kiosk 界" },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "structure.label" &&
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

test("ParcelCheckedLabel throws in isolation via renderDirect and rejects mismatched live text", () => {
  const source = fixtures.theme("inter");
  const base = stockContracts[preset].defaultInput;
  const failingLast: Input = {
    ...base,
    copy: { ...base.copy, unit: "Units 界" },
  };
  const report = fixtures.report(preset, failingLast, source);
  assert.deepEqual(
    report.issues.map((issue) => {
      return issue.slotId;
    }),
    ["copy.unit"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, failingLast, source, 150);
  }, /copy\.unit/);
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
            createElement(ParcelCheckedLabel, {
              slotId: "copy.unit",
              text: "Drifted copy",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
