/** Pooled Donor Allocation checked SVG paint parity across live frames. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getAllocationTokensFromInputAndFrame } from "../presets/PooledDonorAllocation/getAllocationTokensFromInputAndFrame";
import { getAllocationTimelineFromTheme } from "../presets/PooledDonorAllocation/getPooledDonorAllocationTextSlots/getAllocationTimelineFromTheme";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SupportAllocationAlignmentGisFixtures as fixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PooledDonorAllocation/PooledDonorAllocation.schema";

const preset = "pooled-donor-allocation";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _patchZeroStagger(font: string, weight = 400): VideoThemeSource {
  return fixtures.patchTheme({
    font,
    patch: {
      other: {
        video: {
          atomic: {
            fontFamily: { selected: font },
            fontWeight: { selected: weight },
            multiplier: { zero: 0 },
          },
          semantic: {
            motion: { staggerScale: "$atomic.multiplier.zero" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.selected",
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

function _getLiveSlotText(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): string {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const liveTokens = getAllocationTokensFromInputAndFrame({
    input,
    frame,
    motion,
  });
  const purePose = getAllocationTimelineFromTheme(input, theme)[frame];
  liveTokens.forEach((token, index) => {
    const pureToken = purePose.tokens[index];
    assert.ok(
      Math.abs(token.x - pureToken.x) < 1e-3 &&
        Math.abs(token.y - pureToken.y) < 1e-3,
      `token ${index} at frame ${frame}`,
    );
  });
  if (slot.slotId === "pool.remaining") {
    const liveRemaining = liveTokens.filter(propEq("owner", "pool")).length;
    assert.equal(liveRemaining, purePose.poolRemaining);
    return String(liveRemaining);
  }
  const match = slot.slotId.match(/^requests\.(\d+)\.allocatedCredits$/);
  if (!match) {
    return slot.text;
  }
  const requestIndex = Number(match[1]);
  const requestId = input.requests[requestIndex].id;
  const liveArrived = liveTokens.filter((token) => {
    return token.arrived && token.requestId === requestId;
  }).length;
  assert.equal(liveArrived, purePose.arrivedCounts[requestIndex]);
  return String(liveArrived);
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

test("pooled donor allocation painted SVG spans match preflight across tray, pool, scoop, and settled frames", () => {
  const source = _patchZeroStagger("figtreeStudio");
  const base = stockContracts[preset].fixtures[1].input;
  const sideBySide: Input = {
    ...base,
    envelopeArrangement: "side-by-side",
    showAllocationTotals: false,
  };
  [base, sideBySide].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 36, 56, 70, 125, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("pooled donor allocation admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].fixtures[1].input;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = _patchZeroStagger(font, weight);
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

test("pooled donor allocation rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const missingGlyphInput: Input = {
    ...base,
    scenarioCaption: "Fictional funds 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = _patchZeroStagger(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "scenarioCaption" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const classicTheme = fixtures.classic();
  assert.equal(
    fixtures.report(preset, missingGlyphInput, classicTheme).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classicTheme, 150);
  });
});
