import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getDistance,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  BUFFER_INPUT_NAMES,
  BUFFER_INPUTS,
  bufferStage,
  FEW_THEMES,
  getCenters,
  getCopies,
  type Copy,
} from "./bufferStage";
import type { Input } from "../DistanceBufferEnvelope.schema";

const { draw } = bufferStage;

/** The inputs whose copies have something to pass. */
const PASSING_INPUTS = [
  "default",
  "dense",
  "sixSpread",
  "sixTogether",
  "onTheWay",
  "corner",
] as const;

function _getBoxFromCopy({ x, y, r }: Copy): Box {
  return { left: x - r, right: x + r, top: y - r, bottom: y + r };
}

/** How far a word stands from the round edge of a copy. */
function _getGap({ copy, box }: Readonly<{ copy: Copy; box: Box }>): number {
  const middle = {
    left: copy.x,
    right: copy.x,
    top: copy.y,
    bottom: copy.y,
  };
  return getDistance(middle, box) - copy.r;
}

test("no two copies ever share paint", () => {
  FEW_THEMES.forEach((themeName) => {
    BUFFER_INPUT_NAMES.forEach((name) => {
      const input = BUFFER_INPUTS[name];
      getQuarterFrames({ from: 110, to: 143 }).forEach((frame) => {
        const copies = getCopies(draw({ input, frame, themeName }));
        copies.forEach((copy, index) => {
          copies.slice(index + 1).forEach((other) => {
            const gap = Math.hypot(copy.x - other.x, copy.y - other.y);
            assert.ok(
              gap > copy.r + other.r,
              `${themeName} ${name} f${frame} ${copy.id} ${other.id} ${gap}`,
            );
          });
        });
      });
    });
  });
});

test("a copy passes no word, no number and no other point on its way", () => {
  [
    "classic",
    "anticipating-travel",
    "widest-tracking-tall",
    "classic-type-96-spaced-0.4",
    "font-step-3xs-at-36",
    "thickest-lines",
  ].forEach((themeName) => {
    PASSING_INPUTS.forEach((name) => {
      const input: Input = BUFFER_INPUTS[name];
      const centers = getCenters(input);
      getQuarterFrames({ from: 110, to: 143 }).forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const words = getWordsFromMarkup(markup).filter((word) => {
          // The numbers of the plot belong to the points tested below.
          const isInPlot =
            word.right < 416 && word.top > 182 && word.bottom < 558;
          return !isInPlot;
        });
        getCopies(markup).forEach((copy) => {
          const where = `${themeName} ${name} f${frame} ${copy.id}`;
          words.forEach((word) => {
            const isOwn =
              Math.abs((word.left + word.right) / 2 - copy.x) < 1 &&
              Math.abs((word.top + word.bottom) / 2 - copy.y) < 2;
            const gap = _getGap({ copy, box: word });
            assert.ok(isOwn || gap > 0, `${where} on "${word.label}"`);
          });
          const index = input.locations.findIndex(({ id }) => {
            return id === copy.id;
          });
          centers.forEach((center, other) => {
            const own = centers[index];
            const isTogether =
              Math.hypot(center.x - own.x, center.y - own.y) < 16;
            const gap = Math.hypot(copy.x - center.x, copy.y - center.y) - 15.5;
            assert.ok(isTogether || gap > 0, `${where} on point ${other}`);
          });
        });
      });
    });
  });
});

test("every copy carries its number from the first frame on", () => {
  BUFFER_INPUT_NAMES.forEach((name) => {
    const input: Input = BUFFER_INPUTS[name];
    getQuarterFrames({ from: 110, to: 143 }).forEach((frame) => {
      const markup = draw({ input, frame });
      const words = getWordsFromMarkup(markup);
      getCopies(markup).forEach((copy) => {
        const number = input.locations.findIndex(({ id }) => {
          return id === copy.id;
        });
        const isNumbered = words.some((word) => {
          return (
            word.label === String(number + 1) &&
            _isWithin({ inner: word, outer: _getBoxFromCopy(copy) })
          );
        });
        assert.ok(isNumbered, `${name} f${frame} ${copy.id}`);
      });
    });
  });
});

function _isWithin({
  inner,
  outer,
}: Readonly<{ inner: Box; outer: Box }>): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

test("a copy never leaps at the end of its way", () => {
  ["classic", "avandar", "slow-tempo", "fast-tempo"].forEach((themeName) => {
    (["default", "sixSpread", "dense"] as const).forEach((name) => {
      const input: Input = BUFFER_INPUTS[name];
      input.locations.forEach(({ id }) => {
        const places = getQuarterFrames({ from: 110, to: 143 })
          .filter(Number.isInteger)
          .flatMap((frame) => {
            return getCopies(draw({ input, frame, themeName })).filter(
              (copy) => {
                return copy.id === id;
              },
            );
          });
        const steps = places
          .slice(1)
          .map(({ x, y }, index) => {
            return Math.hypot(x - places[index].x, y - places[index].y);
          })
          .filter((step) => {
            return step > 0;
          });
        if (steps.length > 1) {
          const [before, last] = steps.slice(-2);
          assert.ok(last <= 1.5 * before, `${themeName} ${name} ${id}`);
        }
      });
    });
  });
});
