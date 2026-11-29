/** Stormwater Storage Spill checked SVG paint parity across flow phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { SceneLabel } from "../presets/StormwaterStorageSpill/SceneLabel";
import {
  getStormwaterTimelineFromTheme,
  getStormwaterVolumes,
} from "../presets/StormwaterStorageSpill/StormwaterStorageSpillTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/StormwaterStorageSpill/StormwaterStorageSpill.schema";

const preset = "stormwater-storage-spill";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertTimelineParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getStormwaterTimelineFromTheme(input, theme)[frame];
  const volumes = getStormwaterVolumes(input);
  const liveHandleY = 210 + (185 - 210) * motion.reveal(frame, 36);
  const liveOutlet = motion.ramp(
    frame,
    48,
    motion.scale(36),
    motion.travel.easing,
  );
  const liveSpill = motion.ramp(
    frame,
    84,
    motion.scale(24),
    motion.travel.easing,
  );
  const liveDetentionHeight =
    (volumes.detained / volumes.incoming) * 140 * liveOutlet;
  assert.ok(Math.abs(liveHandleY - pose.handleY) < 1e-5);
  assert.ok(Math.abs(liveOutlet - pose.outletProgress) < 1e-5);
  assert.ok(Math.abs(liveSpill - pose.spillProgress) < 1e-5);
  assert.ok(Math.abs(liveDetentionHeight - pose.detentionHeight) < 1e-5);
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertTimelineParity(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("stormwater storage spill painted SVG spans match preflight across right-spill, left-spill, and hidden-balance modes", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 36, 48, 72, 96, 120, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });

  const hiddenMarkup = fixtures.render(
    preset,
    stockContracts[preset].fixtures[1].input,
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="balance"/);
});

test("stormwater storage spill admits and paints all twelve primary face and weight instances", () => {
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

test("stormwater storage spill admits Classic, throws on isolated direct paint, and rejects live-text drift", () => {
  const base = stockContracts[preset].defaultInput;
  const isolatedUnsupported: Input = {
    ...base,
    copy: { ...base.copy, disclaimer: "Schematic note 界" },
  };
  assert.equal(
    fixtures.report(preset, isolatedUnsupported, fixtures.classic()).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(
      preset,
      isolatedUnsupported,
      fixtures.classic(),
      150,
    );
  });
  const source = fixtures.theme("figtreeStudio");
  assert.throws(() => {
    return fixtures.renderDirect(preset, isolatedUnsupported, source, 150);
  }, /copy\.disclaimer/);
  const declared = fixtures.slots(preset, base, source);
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(
          StockTextSlotsContext.Provider,
          { value: declared },
          createElement(
            "svg",
            null,
            createElement(SceneLabel, {
              slotId: "copy.disclaimer",
              text: "Drifted live text",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
