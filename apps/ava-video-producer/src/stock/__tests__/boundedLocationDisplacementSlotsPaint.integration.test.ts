/** Bounded Location Displacement checked SVG paint parity and motion sync. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getBoundedTimelineFromTheme } from "../presets/BoundedLocationDisplacement/BoundedLocationDisplacementTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/BoundedLocationDisplacement/BoundedLocationDisplacement.schema";

const preset = "bounded-location-displacement";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertTimelineMatchesMotion(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getBoundedTimelineFromTheme(input, theme)[frame];
  const offsetProgress = motion.ramp(
    frame,
    13,
    motion.scale(57),
    motion.travel.easing,
  );
  assert.ok(Math.abs(pose.offsetProgress - offsetProgress) < 1e-5);
  input.locations.forEach((_location, index) => {
    const reveal = motion.reveal(frame, 70 + index * motion.scaleStagger(2));
    assert.ok(Math.abs(pose.publicOpacities[index] - reveal) < 1e-5);
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertTimelineMatchesMotion(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (slot.slotId.endsWith(".publicIndex") && frame < 71) {
      assert.doesNotMatch(
        markup,
        new RegExp(`data-text-slot="${slot.slotId.replaceAll(".", "\\.")}"`),
      );
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("bounded location painted SVG spans match preflight before and after public disclosure", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [30, 70, 90, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("bounded location admits and paints all twelve primary face and weight instances", () => {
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

test("bounded location rejects missing glyphs under curated faces while admitting Classic", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    copy: {
      ...stockContracts[preset].defaultInput.copy,
      context: "Geography 界",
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

  const classic = fixtures.classic();
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});

function _patchTallDataTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.xl",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

test("bounded location throws from DisclosedMarker and LocalOffsetMarker when isolated slots fail", () => {
  const base = stockContracts[preset].defaultInput;
  const singleLocation: Input = { ...base, locations: [base.locations[0]] };
  const tallDataFace = _patchTallDataTheme();
  const publicReport = fixtures.report(preset, singleLocation, tallDataFace);
  assert.equal(publicReport.ok, false);
  assert.ok(
    publicReport.issues.every(propEq("slotId", "locations.0.publicIndex")),
    JSON.stringify(publicReport.issues),
  );
  assert.doesNotThrow(() => {
    return fixtures.renderDirect(preset, singleLocation, tallDataFace, 30);
  });
  assert.throws(() => {
    return fixtures.renderDirect(preset, singleLocation, tallDataFace, 150);
  }, /locations\.0\.publicIndex/);
  const topEdgeLocal: Input = {
    ...base,
    locations: [
      { ...base.locations[0], x: 50, y: 10, offsetX: 0, offsetY: -10 },
    ],
  };
  assert.throws(() => {
    return fixtures.renderDirect(preset, topEdgeLocal, tallDataFace, 30);
  }, /locations\.0\.localIndex/);
});
