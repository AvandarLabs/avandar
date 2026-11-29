/** Shelter Usable Area Capacity checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getFloorTileGeometryFromInputAndFrame } from "../presets/ShelterUsableAreaCapacity/getFloorTileGeometryFromInputAndFrame";
import { ShelterCapacityCheckedLabel } from "../presets/ShelterUsableAreaCapacity/ShelterCapacityCheckedLabel";
import { getShelterTimelineFromTheme } from "../presets/ShelterUsableAreaCapacity/ShelterUsableAreaCapacityTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ShelterUsableAreaCapacity/ShelterUsableAreaCapacity.schema";

const preset = "shelter-usable-area-capacity";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertPoseParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): number[] {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getShelterTimelineFromTheme(input, resolved)[frame];
  assert.ok(Math.abs(motion.reveal(frame, 108) - pose.reveal) < 1e-4);
  return input.floorTiles.map((tile, index) => {
    const live = getFloorTileGeometryFromInputAndFrame({
      input,
      tile,
      frame,
      motion,
    });
    const expected = pose.tiles[index];
    assert.ok(Math.abs(live.x - expected.x) < 1e-4);
    assert.ok(Math.abs(live.y - expected.y) < 1e-4);
    assert.ok(Math.abs(live.width - expected.width) < 1e-4);
    assert.ok(Math.abs(live.height - expected.height) < 1e-4);
    return live.y;
  });
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const liveTileYByIndex = _assertPoseParity(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const tileMatch = slot.slotId.match(/^floorTiles\.(\d+)\.roleNumber$/);
    const liveY = tileMatch
      ? liveTileYByIndex[Number(tileMatch[1])] + 36
      : slot.y;
    assertGeospatialSlotPaint(measured.value, markup, { x: slot.x, y: liveY });
  });
}

test("shelter-usable-area-capacity painted SVG spans and lifting tiles match preflight", () => {
  const source = fixtures.theme("figtreeStudio");
  const base = stockContracts[preset].defaultInput;
  [base, stockContracts[preset].fixtures[3].input].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [0, 54, 90, 114, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
  const allSleepingMarkup = fixtures.render(
    preset,
    {
      ...base,
      floorTiles: base.floorTiles.map((tile) => {
        return { ...tile, role: "sleeping" as const };
      }),
    },
    source,
    150,
  );
  assert.doesNotMatch(allSleepingMarkup, /data-text-slot="floorTiles\./);
});

test("shelter-usable-area-capacity admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      assert.equal(fixtures.report(preset, input, source).ok, true);
      _assertPaintedFrame(input, source, 54);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("shelter-usable-area-capacity admits Classic, throws on isolated direct paint, and rejects live-text drift", () => {
  const base = stockContracts[preset].defaultInput;
  const isolatedUnsupported: Input = {
    ...base,
    copy: { ...base.copy, spare: "Spare 界" },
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
  }, /copy\.spare/);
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
            createElement(ShelterCapacityCheckedLabel, {
              slotId: "copy.context",
              text: "Drifted live text",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
