/** Saved Seed Season Return checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getCultivatorHandFromFrame } from "../presets/SavedSeedSeasonReturn/getCultivatorHandFromFrame";
import { getSeedTimelineFromTheme } from "../presets/SavedSeedSeasonReturn/getSavedSeedSeasonReturnTextSlots/getSeedTimelineFromTheme";
import { getSeedSceneFromFrame } from "../presets/SavedSeedSeasonReturn/getSeedSceneFromFrame";
import { getSeedBalanceCaptionsLayout } from "../presets/SavedSeedSeasonReturn/SeedBalanceCaptions/getSeedBalanceCaptionsLayout";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SavedSeedSeasonReturn/SavedSeedSeasonReturn.schema";

const preset = "saved-seed-season-return";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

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
  const balanceIds = [
    "balanceLabels.currentUse",
    "balanceLabels.reserved",
    "balanceLabels.storageLoss",
    "balanceLabels.sown",
  ];
  const balanceIndex = balanceIds.indexOf(slotId);
  if (balanceIndex >= 0) {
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

test("saved-seed-season-return rejects unsupported glyphs under curated faces while keeping Classic paint", () => {
  const missingGlyph: Input = {
    ...stockContracts[preset].defaultInput,
    evidenceLabel: "Fictional quantities 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyph, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "evidenceLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyph, source, 150);
    });
  });
  const classicTheme = fixtures.theme("arial");
  assert.equal(fixtures.report(preset, missingGlyph, classicTheme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyph, classicTheme, 150);
  });
});
