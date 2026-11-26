/** Retail Shelf Replenishment checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getOrderSlipPoseFromFrame } from "../presets/RetailShelfReplenishment/getOrderSlipPoseFromFrame";
import { getShelfTimelineFromTheme } from "../presets/RetailShelfReplenishment/getRetailShelfReplenishmentTextSlots/getShelfTimelineFromTheme";
import { getShelfUnitsFromInputAndFrame } from "../presets/RetailShelfReplenishment/getShelfUnitsFromInputAndFrame";
import {
  DEFAULT_INPUT,
  MINIMUM_INPUT,
} from "../presets/RetailShelfReplenishment/RetailShelfReplenishment.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const { patchDataText, patchTheme, render, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "retail-shelf-replenishment";

const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

test("retail-shelf-replenishment keeps painted text identical to preflight across faces", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = patchDataText({ font, weight });
    const checked = report(PRESET, DEFAULT_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight} must pass`);
    const markup = render(PRESET, DEFAULT_INPUT, source, 0);
    slots(PRESET, DEFAULT_INPUT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
  });
});

test("retail-shelf-replenishment matches live motion poses and dynamic quantity counters", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const timeline = getShelfTimelineFromTheme(DEFAULT_INPUT, resolved);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  [32, 90, 150].forEach((frame) => {
    const pose = timeline[frame];
    const liveSlip = getOrderSlipPoseFromFrame({ frame, motion });
    const liveUnits = getShelfUnitsFromInputAndFrame({
      input: DEFAULT_INPUT,
      frame,
      motion,
    });
    assert.ok(Math.abs(liveSlip.x - pose.orderSlipX) < 1e-5);
    assert.ok(Math.abs(liveSlip.y - pose.orderSlipY) < 1e-5);
    liveUnits.forEach((unit, unitIndex) => {
      assert.ok(Math.abs(unit.x - pose.units[unitIndex].x) < 1e-5);
      assert.ok(Math.abs(unit.y - pose.units[unitIndex].y) < 1e-5);
      assert.equal(unit.owner, pose.units[unitIndex].owner);
    });
    const markup = render(PRESET, DEFAULT_INPUT, source, frame);
    const quantitySlot = slots(PRESET, DEFAULT_INPUT, source).find((slot) => {
      return slot.slotId === "goods.0.quantity";
    });
    assert.ok(quantitySlot);
    const measured = getStockTextLayoutFromSlot({
      ...quantitySlot,
      text: String(pose.shelfQuantities[0]),
    });
    assert.equal(measured.ok, true);
    assertGeospatialSlotPaint(measured.value, markup);
  });
});

test("retail-shelf-replenishment exercises Classic, hidden toggles, and throwing render paths", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const hiddenMarkup = render(
    PRESET,
    { ...DEFAULT_INPUT, showOrderSlip: false, showQuantityLabels: false },
    source,
    150,
  );
  assert.equal(hiddenMarkup.includes('data-text-slot="labels.order"'), false);
  assert.equal(
    hiddenMarkup.includes('data-text-slot="goods.0.quantity"'),
    false,
  );
  const failingQuantityTheme = patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { huge: 40 },
            multiplier: { triple: 3 },
          },
          semantic: {
            stroke: {
              emphasis: "$atomic.strokeWidth.huge",
              scale: "$atomic.multiplier.triple",
            },
            text: {
              graphic: {
                secondary: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.140",
                  weight: "$atomic.fontWeight.regular",
                  color: "$color.textMuted",
                },
              },
            },
          },
        },
      },
    },
  });
  const failingQuantityInput = {
    ...MINIMUM_INPUT,
    labels: { retailer: "", shopper: "", order: "", delivery: "", unit: "" },
    scenarioCaption: "S",
    showQuantityLabels: true,
  };
  assert.throws(() => {
    return render(PRESET, failingQuantityInput, failingQuantityTheme, 150);
  });
  const unsupported = { ...DEFAULT_INPUT, scenarioCaption: "Unsupported 界" };
  assert.doesNotThrow(() => {
    return render(PRESET, unsupported, DEFAULT_VIDEO_THEME_SOURCE, 150);
  });
  assert.throws(() => {
    return render(PRESET, unsupported, source, 150);
  });
});
