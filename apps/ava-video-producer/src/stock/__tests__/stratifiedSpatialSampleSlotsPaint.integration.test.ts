/** Stratified Spatial Sample checked SVG paint parity for keys and counts. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { SampleSummaryCount } from "../presets/StratifiedSpatialSample/SampleSummaryCount";
import { StratifiedCheckedLabel } from "../presets/StratifiedSpatialSample/StratifiedCheckedLabel";
import { getStratifiedTimelineFromTheme } from "../presets/StratifiedSpatialSample/StratifiedSpatialSampleTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/StratifiedSpatialSample/StratifiedSpatialSample.schema";

const preset = "stratified-spatial-sample";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

const COUNT_INDEX_BY_SLOT_ID: ReadonlyMap<string, number> = new Map([
  ["counts.selected", 0],
  ["counts.eligible", 1],
  ["counts.unsampled", 2],
]);

function _getLiveSlotText(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): string {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getStratifiedTimelineFromTheme(input, theme)[frame];
  const liveLift =
    14 * motion.ramp(frame, 36, motion.scale(72), motion.travel.easing);
  assert.ok(Math.abs(liveLift - pose.selectedLift) < 1e-5);
  const countIndex = COUNT_INDEX_BY_SLOT_ID.get(slot.slotId);
  if (countIndex === undefined) {
    return slot.text;
  }
  const totals = [
    input.selectedSiteIds.length,
    input.sites.length,
    input.sites.length - input.selectedSiteIds.length,
  ];
  const countAt = 108 + countIndex * motion.stagger.list;
  const liveCount = motion.count(
    frame,
    countAt,
    totals[countIndex],
    motion.scale(28),
  );
  const liveOpacity = motion.ramp(
    frame,
    countAt,
    motion.panel,
    motion.reveal.easing,
  );
  assert.equal(liveCount, pose.displayedCounts[countIndex]);
  assert.ok(Math.abs(liveOpacity - pose.countOpacities[countIndex]) < 1e-5);
  return String(liveCount);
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

function _paintIsolatedComponent(
  source: VideoThemeSource,
  declared: readonly TextSlot[],
  node: ReturnType<typeof createElement>,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(
        StockTextSlotsContext.Provider,
        { value: declared },
        createElement("svg", null, node),
      ),
    }),
  );
}

function _createQuestionGlowTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { glow: { selected: { blur: 6, spread: 2, opacity: 0.6 } } },
          semantic: {
            text: {
              graphic: {
                question: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.xl",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.text",
                  glow: "$atomic.glow.selected",
                },
              },
            },
          },
        },
      },
    },
  });
}

function _createRoughShapeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _getIssueSlotIds(
  input: Readonly<Input>,
  source: VideoThemeSource,
): string[] {
  return fixtures.report(preset, input, source).issues.map(prop("slotId"));
}

test("stratified spatial sample painted SVG spans match preflight across raw keys, wrapped labels, and animated counts", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 72, 116, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    stockContracts[preset].defaultInput,
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="sites\.1\.label"/);
});

test("stratified spatial sample admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 116);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("stratified spatial sample admits Classic, throws on isolated direct paint, and rejects live-text drift", () => {
  const base = stockContracts[preset].defaultInput;
  const isolated: Input = { ...base, copy: { ...base.copy, unit: "Unit 界" } };
  assert.equal(fixtures.report(preset, isolated, fixtures.classic()).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, isolated, fixtures.classic(), 150);
  });
  const source = fixtures.theme("figtreeStudio");
  assert.throws(() => {
    return fixtures.renderDirect(preset, isolated, source, 150);
  }, /copy\.unit/);
  assert.throws(() => {
    return fixtures.renderDirect(preset, base, _createQuestionGlowTheme(), 150);
  }, /counts\.selected/);
  const declared = fixtures.slots(preset, base, source);
  assert.throws(() => {
    return _paintIsolatedComponent(
      source,
      declared,
      createElement(StratifiedCheckedLabel, {
        slotId: "copy.unit",
        text: "Drift",
      }),
    );
  }, /invalid-input slotContext/);
  assert.throws(() => {
    return _paintIsolatedComponent(
      source,
      declared,
      createElement(SampleSummaryCount, {
        slotId: "counts.selected",
        displayedQuantity: 999,
      }),
    );
  }, /invalid-input slotContext/);
});

test("stratified spatial sample throws directly in BoundaryCallout, StratumKey, and SiteKey with earlier slots passing", () => {
  const base = stockContracts[preset].defaultInput;
  const roughShape = _createRoughShapeTheme();
  assert.equal(
    new Set(_getIssueSlotIds(base, roughShape)).has("strata.0.calloutKey"),
    true,
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, base, roughShape, 150);
  }, /strata\.0\.calloutKey/);

  const wrappedContext: Input = {
    ...base,
    copy: { ...base.copy, context: "WWWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW" },
  };
  const tallContext = fixtures.patchDataText({
    font: "figtreeStudio",
    weight: 700,
    letterSpacing: 0.4,
    lineHeight: 2.6,
  });
  const keyIssueIds = new Set(_getIssueSlotIds(wrappedContext, tallContext));
  assert.equal(keyIssueIds.has("strata.0.calloutKey"), false);
  assert.equal(keyIssueIds.has("strata.0.key"), true);
  assert.throws(() => {
    return fixtures.renderDirect(preset, wrappedContext, tallContext, 150);
  }, /strata\.0\.key/);

  const dense = stockContracts[preset].fixtures[2].input;
  const mono = fixtures.theme("jetbrainsMono");
  assert.deepEqual(_getIssueSlotIds(dense, mono), [
    "sites.9.key",
    "sites.10.key",
    "sites.11.key",
  ]);
  assert.throws(() => {
    return fixtures.renderDirect(preset, dense, mono, 150);
  }, /sites\.9\.key/);
});
