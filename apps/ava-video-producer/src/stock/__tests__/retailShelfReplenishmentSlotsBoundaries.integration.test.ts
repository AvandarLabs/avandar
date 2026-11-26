/** Retail Shelf Replenishment face, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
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
): VideoThemeSource {
  return patchTheme({
    font: "inter",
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
    DEFAULT_INPUT,
    _patchStroke("default", 12, 3),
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

test("retail-shelf-replenishment enforces obstacle-free clearance between good label and quantity", () => {
  const baseInput = {
    ...MINIMUM_INPUT,
    goods: [
      {
        ...MINIMUM_INPUT.goods[0],
        label: "W".repeat(24),
      },
    ],
    showQuantityLabels: false,
  };
  const tightStyle = patchDataText({
    font: "inter",
    lineHeight: 2,
    weight: 400,
    letterSpacing: 0.25,
  });
  const passingControl = report(PRESET, baseInput, tightStyle);
  const collidingPair = report(
    PRESET,
    { ...baseInput, showQuantityLabels: true },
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
        issue.slotId === "goods.0.quantity" &&
        issue.reason === "height-overflow"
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
      checked.issues.filter((issue) => {
        return issue.reason === "invalid-input";
      }),
      [],
    );
  });
});
