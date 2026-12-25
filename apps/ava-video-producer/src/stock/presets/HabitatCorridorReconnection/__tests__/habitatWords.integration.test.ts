import assert from "node:assert/strict";
import test from "node:test";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getMarkupWithoutHandDrawnLines } from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  drawHabitat,
  getPaintThemesForInput,
  getRoute,
  HABITAT_INPUT_NAMES,
  HABITAT_INPUTS,
} from "./habitatStage";

HABITAT_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or the plan: ${name}`, () => {
    const input = HABITAT_INPUTS[name];
    getPaintThemesForInput(name).forEach((themeName) => {
      [20, 40, 57, 79, 112].forEach((frame) => {
        const clashes = listWordClashes({
          markup: getMarkupWithoutHandDrawnLines(
            drawHabitat({ frame, input, themeName }),
          ),
          isMark: ({ data }) => {
            return ["data-road", "data-habitat-patch", "data-land-band"].some(
              (mark) => {
                return data[mark] !== undefined;
              },
            );
          },
        });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
      });
    });
  });
});

/** Places along the middle of the strip, a few units apart. */
function _getStripMiddle(markup: string): Array<{ x: number; y: number }> {
  const route = getRoute(markup);
  return route.slice(1).flatMap((to, index) => {
    const from = route[index];
    return Array.from({ length: 41 }, (_, step) => {
      return {
        x: from.x + ((to.x - from.x) * step) / 40,
        y: from.y + ((to.y - from.y) * step) / 40,
      };
    });
  });
}

test("the strip runs clear of every word while it is laid and raised", () => {
  HABITAT_INPUT_NAMES.forEach((name) => {
    const input = HABITAT_INPUTS[name];
    getPaintThemesForInput(name).forEach((themeName) => {
      [40, 57, 66, 79].forEach((frame) => {
        const markup = drawHabitat({ frame, input, themeName });
        const middle = _getStripMiddle(markup);
        getWordsFromMarkup(markup).forEach((word) => {
          const distance = Math.min(
            ...middle.map(({ x, y }) => {
              return Math.hypot(
                Math.max(word.left - x, 0, x - word.right),
                Math.max(word.top - y, 0, y - word.bottom),
              );
            }),
          );
          const where = `${themeName} ${name} f${frame} ${word.label}`;
          assert.ok(distance > 15, `${where} ${distance}`);
        });
      });
    });
  });
});
