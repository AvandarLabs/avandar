/** Retail Shelf Replenishment face, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  DEFAULT_INPUT,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "../presets/RetailShelfReplenishment/RetailShelfReplenishment.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const { patchDataText, patchTheme, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "retail-shelf-replenishment";

function _patchStroke(
  token: "default" | "emphasis",
  width: number,
  scale: number,
  lineHeight = 1.5,
): VideoThemeSource {
  return patchTheme({
    font: "inter",
    lineHeight,
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { heavy: width },
            multiplier: { selected: scale },
          },
          semantic: {
            stroke: {
              [token]: "$atomic.strokeWidth.heavy",
              scale: "$atomic.multiplier.selected",
            },
          },
        },
      },
    },
  });
}

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              heavy: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            corner: { scale: "$atomic.multiplier.extreme" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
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

test("retail-shelf-replenishment separates faces on order rail wrap height", () => {
  const input = {
    ...MINIMUM_INPUT,
    showQuantityLabels: false,
    labels: {
      ...MINIMUM_INPUT.labels,
      order: "W".repeat(26),
      delivery: "Delivery",
    },
  };
  const mono = report(
    PRESET,
    input,
    patchDataText({
      font: "jetbrainsMono",
      weight: 400,
      letterSpacing: 0.35,
      lineHeight: 2,
    }),
  );
  const inter = report(
    PRESET,
    input,
    patchDataText({
      font: "inter",
      weight: 400,
      letterSpacing: 0.35,
      lineHeight: 2,
    }),
  );
  assert.equal(mono.ok, true);
  assert.equal(inter.ok, false);
  assert.ok(
    inter.issues.some((issue) => {
      return (
        issue.slotId === "labels.order" && issue.reason === "height-overflow"
      );
    }),
  );
});

test("retail-shelf-replenishment rejects shelf upright and basket stroke collisions", () => {
  const heavyUpright = report(
    PRESET,
    DENSE_INPUT,
    _patchStroke("emphasis", 12, 3),
  );
  assert.equal(heavyUpright.ok, false);
  assert.ok(
    heavyUpright.issues.some((issue) => {
      return (
        issue.slotId === "goods.0.label" && issue.reason === "word-overflow"
      );
    }),
  );
  const heavyBasket = report(
    PRESET,
    {
      ...DEFAULT_INPUT,
      labels: { ...DEFAULT_INPUT.labels, shopper: "W".repeat(24) },
    },
    _patchStroke("default", 12, 3, 2),
  );
  assert.equal(heavyBasket.ok, false);
  assert.ok(
    heavyBasket.issues.some((issue) => {
      return (
        issue.slotId === "labels.shopper" && issue.reason === "height-overflow"
      );
    }),
  );
});

const WHITESPACE_GOOD_INPUT = {
  ...MINIMUM_INPUT,
  showQuantityLabels: false,
  showOrderSlip: false,
  labels: {
    retailer: "R",
    shopper: "S",
    order: "O",
    delivery: "D",
    unit: "U",
  },
  scenarioCaption: "C",
  goods: [
    {
      ...MINIMUM_INPUT.goods[0],
      id: "g0",
      label: "WWWW WWWW WWWW WWWW WWWW",
      openingUnits: 1,
      incomingUnits: 1,
      selectedUnits: 1,
    },
    {
      ...MINIMUM_INPUT.goods[0],
      id: "g1",
      label: " ",
      openingUnits: 1,
      incomingUnits: 0,
      selectedUnits: 0,
    },
    {
      ...MINIMUM_INPUT.goods[0],
      id: "g2",
      label: "",
      openingUnits: 1,
      incomingUnits: 0,
      selectedUnits: 0,
    },
  ],
};

test("retail-shelf-replenishment enforces symmetric two-sided clearance across whitespace good label", () => {
  const tightStyle = patchDataText({
    font: "inter",
    lineHeight: 4.8,
    weight: 700,
    letterSpacing: 0.25,
  });
  const passingControl = report(PRESET, WHITESPACE_GOOD_INPUT, tightStyle);
  const collidingPair = report(
    PRESET,
    {
      ...WHITESPACE_GOOD_INPUT,
      goods: [
        WHITESPACE_GOOD_INPUT.goods[0],
        WHITESPACE_GOOD_INPUT.goods[1],
        { ...WHITESPACE_GOOD_INPUT.goods[2], label: "Peer" },
      ],
    },
    tightStyle,
  );
  assert.equal(passingControl.ok, true);
  assert.equal(collidingPair.ok, false);
  assert.ok(
    collidingPair.issues.some((issue) => {
      return (
        issue.slotId === "goods.0.label" && issue.reason === "height-overflow"
      );
    }),
  );
  assert.ok(
    collidingPair.issues.some((issue) => {
      return (
        issue.slotId === "goods.2.label" && issue.reason === "height-overflow"
      );
    }),
  );
});

test("retail-shelf-replenishment clamps extreme post-clearance bounds without invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  [DEFAULT_INPUT, MINIMUM_INPUT, DENSE_INPUT].forEach((input) => {
    const declared = slots(PRESET, input, extremeSource);
    assert.ok(
      declared.every((slot) => {
        return (
          slot.availableBounds === undefined ||
          (slot.availableBounds.width >= 0.01 &&
            slot.availableBounds.height >= 0.01)
        );
      }),
    );
    const checked = report(PRESET, input, extremeSource);
    assert.equal(checked.ok, false);
    assert.deepEqual(
      checked.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});
