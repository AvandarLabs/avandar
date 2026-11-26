/** Retail Shelf Replenishment slot inventory and fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/RetailShelfReplenishment/RetailShelfReplenishment.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";

const { render, report, slots, theme } = ConsentReturnBallotShelfFixtures;
const PRESET = "retail-shelf-replenishment";

test("retail-shelf-replenishment declares order, good, quantity, rail, and caption slots conditionally", () => {
  const defaultIds = slots(PRESET, DEFAULT_INPUT).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(defaultIds, [
    "labels.order",
    "goods.0.label",
    "goods.0.quantity",
    "goods.1.label",
    "goods.1.quantity",
    "labels.retailer",
    "labels.shopper",
    "labels.delivery",
    "labels.unit",
    "scenarioCaption",
  ]);
  const toggledIds = slots(PRESET, {
    ...DEFAULT_INPUT,
    showOrderSlip: false,
    showQuantityLabels: false,
  }).map((slot) => {
    return slot.slotId;
  });
  assert.equal(toggledIds.includes("labels.order"), false);
  assert.equal(toggledIds.includes("goods.0.quantity"), false);
  assert.equal(toggledIds.includes("goods.1.quantity"), false);
});

test("retail-shelf-replenishment passes every shipped fixture across Classic and curated faces", () => {
  const sources = [
    DEFAULT_VIDEO_THEME_SOURCE,
    theme("figtreeStudio"),
    theme("inter"),
    theme("jetbrainsMono"),
  ];
  fixtures.forEach((fixture) => {
    sources.forEach((source) => {
      const checked = report(PRESET, fixture.input, source);
      assert.equal(
        checked.ok,
        true,
        `${fixture.id} must fit: ${JSON.stringify(checked.issues)}`,
      );
      assert.doesNotThrow(() => {
        return render(PRESET, fixture.input, source, 150);
      });
    });
  });
});
