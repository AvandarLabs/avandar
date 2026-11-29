/** Saved Seed Season Return checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getCultivatorHandFromFrame } from "../presets/SavedSeedSeasonReturn/getCultivatorHandFromFrame";
import { getSeedTimelineFromTheme } from "../presets/SavedSeedSeasonReturn/getSavedSeedSeasonReturnTextSlots/getSeedTimelineFromTheme";
import { getSeedSceneFromFrame } from "../presets/SavedSeedSeasonReturn/getSeedSceneFromFrame";
import { SavedSeedCheckedLabel } from "../presets/SavedSeedSeasonReturn/SavedSeedCheckedLabel";
import { getSeedBalanceCaptionsLayout } from "../presets/SavedSeedSeasonReturn/SeedBalanceCaptions/getSeedBalanceCaptionsLayout";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SavedSeedSeasonReturn/SavedSeedSeasonReturn.schema";

const preset = "saved-seed-season-return";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

const BALANCE_INDEX_BY_SLOT_ID: ReadonlyMap<string, number> = new Map([
  ["balanceLabels.currentUse", 0],
  ["balanceLabels.reserved", 1],
  ["balanceLabels.storageLoss", 2],
  ["balanceLabels.sown", 3],
]);

function _getLiveSlotText(
  input: Readonly<Input>,
  frame: number,
  slotId: string,
  scene: ReturnType<typeof getSeedSceneFromFrame>,
): string | undefined {
  if (slotId === "seasons.harvestLabel") {
    return frame < 49
      ? input.seasons.harvestLabel
      : frame < 101
        ? input.seasons.storageLabel
        : input.seasons.plantingLabel;
  }
  const balance = getSeedBalanceCaptionsLayout({ input, scene, frame });
  const balanceIndex = BALANCE_INDEX_BY_SLOT_ID.get(slotId);
  if (balanceIndex !== undefined) {
    return balance.names[balanceIndex];
  }
  const match = slotId.match(/^quantities\.(\d+)$/);
  return match
    ? `${balance.values[Number(match[1])] / 100} ${input.crop.unitLabel}`
    : undefined;
}

function _assertPoseParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): ReturnType<typeof getSeedSceneFromFrame> {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const liveScene = getSeedSceneFromFrame({ input, frame, motion });
  const liveHand = getCultivatorHandFromFrame({
    scene: liveScene,
    frame,
    motion,
  });
  const pose = getSeedTimelineFromTheme(input, resolved)[frame];
  assert.ok(Math.abs(liveScene.lidOpen - pose.lidOpen) < 1e-5);
  assert.ok(
    Math.abs(liveScene.reservePosition.x - pose.reservePosition.x) < 1e-5 &&
      Math.abs(liveScene.reservePosition.y - pose.reservePosition.y) < 1e-5,
  );
  assert.ok(
    Math.abs(liveHand.x - pose.hand.x) < 1e-5 &&
      Math.abs(liveHand.y - pose.hand.y) < 1e-5,
  );
  return liveScene;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const liveScene = _assertPoseParity(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const liveText = _getLiveSlotText(input, frame, slot.slotId, liveScene);
    const effective =
      liveText === undefined ? slot : { ...slot, text: liveText };
    const measured = getStockTextLayoutFromSlot(effective);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("saved-seed-season-return painted SVG spans and poses match preflight across all seasonal phases", () => {
  const source = fixtures.theme("figtreeStudio");
  const base = stockContracts[preset].defaultInput;
  [base, stockContracts[preset].fixtures[3].input].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [6, 30, 72, 86, 112, 134, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
  const hiddenMarkup = fixtures.render(
    preset,
    { ...base, showQuantities: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="quantities\./);
});

test("saved-seed-season-return admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      assert.equal(fixtures.report(preset, input, source).ok, true);
      _assertPaintedFrame(input, source, 30);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("saved-seed-season-return admits Classic, throws on isolated direct paint, and rejects live-text drift", () => {
  const base = stockContracts[preset].defaultInput;
  const isolatedUnsupported: Input = {
    ...base,
    balanceLabels: { ...base.balanceLabels, sown: "Sown 界" },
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
  }, /balanceLabels\.sown/);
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
            createElement(SavedSeedCheckedLabel, {
              slotId: "evidenceLabel",
              text: "Drifted live text",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
