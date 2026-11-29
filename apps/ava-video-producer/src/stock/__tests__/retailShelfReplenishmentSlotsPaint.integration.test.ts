/** Retail Shelf Replenishment checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getOrderSlipPoseFromFrame } from "../presets/RetailShelfReplenishment/getOrderSlipPoseFromFrame";
import { getShelfTimelineFromTheme } from "../presets/RetailShelfReplenishment/getRetailShelfReplenishmentTextSlots/getShelfTimelineFromTheme";
import { getShelfUnitsFromInputAndFrame } from "../presets/RetailShelfReplenishment/getShelfUnitsFromInputAndFrame";
import {
  DEFAULT_INPUT,
  MINIMUM_INPUT,
} from "../presets/RetailShelfReplenishment/RetailShelfReplenishment.fixtures";
import { ShelfCheckedLabel } from "../presets/RetailShelfReplenishment/ShelfCheckedLabel";
import { GenericGoodQuantityText } from "../presets/RetailShelfReplenishment/ShelfLabels/GenericGoodQuantityText";
import { GoodQuantityText } from "../presets/RetailShelfReplenishment/ShelfLabels/GoodQuantityText";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

const {
  classic,
  patchDataText,
  patchTheme,
  render,
  renderDirect,
  report,
  slots,
} = ConsentReturnBallotShelfFixtures;
const PRESET = "retail-shelf-replenishment";

const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

function _paintIsolatedSvg(
  source: VideoThemeSource,
  declared: readonly TextSlot[],
  child: ReturnType<typeof createElement>,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(
        StockTextSlotsContext.Provider,
        { value: declared },
        createElement("svg", null, child),
      ),
    }),
  );
}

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
    assert.ok(Math.abs(liveSlip.x - pose.orderSlipX) < 1e-4);
    assert.ok(Math.abs(liveSlip.y - pose.orderSlipY) < 1e-4);
    liveUnits.forEach((unit, unitIndex) => {
      assert.ok(Math.abs(unit.x - pose.units[unitIndex].x) < 1e-4);
      assert.ok(Math.abs(unit.y - pose.units[unitIndex].y) < 1e-4);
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

test("retail-shelf-replenishment admits Classic, hides disabled toggles, and throws on isolated invalid components", () => {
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
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  assert.throws(() => {
    return renderDirect(PRESET, MINIMUM_INPUT, failingQuantityTheme, 150);
  }, /goods\.0\.quantity/);
  const unsupported = { ...DEFAULT_INPUT, scenarioCaption: "Unsupported 界" };
  assert.doesNotThrow(() => {
    return render(PRESET, unsupported, classic(), 150);
  });
  assert.throws(() => {
    return renderDirect(PRESET, unsupported, source, 150);
  }, /scenarioCaption/);
});

test("retail-shelf-replenishment rejects live text drift on ShelfCheckedLabel and GoodQuantityText", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const declared = slots(PRESET, DEFAULT_INPUT, source);
  const quantitySlot = declared.find((slot) => {
    return slot.slotId === "goods.0.quantity";
  });
  if (!quantitySlot || quantitySlot.policy !== "single-line") {
    throw new Error("Expected single-line quantity slot");
  }
  const measured = getStockTextLayoutFromSlot(quantitySlot);
  if (!measured.ok || measured.value.profile !== "generic") {
    throw new Error("Expected generic shelf quantity layout");
  }
  const driftedChildren = [
    createElement(ShelfCheckedLabel, {
      slotId: "scenarioCaption",
      text: "Drifted caption",
    }),
    createElement(GoodQuantityText, {
      index: 0,
      goodId: DEFAULT_INPUT.goods[0].id,
      quantity: 99,
    }),
    createElement(GenericGoodQuantityText, {
      slot: quantitySlot,
      goodId: DEFAULT_INPUT.goods[0].id,
      quantityText: "99",
      style: measured.value.style,
      run: measured.value.layout.lines[0]?.run,
    }),
  ];
  driftedChildren.forEach((child) => {
    assert.throws(() => {
      return _paintIsolatedSvg(source, declared, child);
    }, /invalid-input slotContext/);
  });
});
