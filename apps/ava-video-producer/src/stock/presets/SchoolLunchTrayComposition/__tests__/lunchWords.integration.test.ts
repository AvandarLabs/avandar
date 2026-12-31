import assert from "node:assert/strict";
import test from "node:test";
import {
  getMarkupWithoutHandDrawnLines,
  listStruckWords,
} from "../../../../../tests/helpers/listStruckWords";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  drawLunch,
  getPaintThemesForInput,
  LUNCH_INPUT_NAMES,
  LUNCH_INPUTS,
  lunchStage,
} from "./lunchStage";

/**
 * Names in slots keep the line height of the theme, which another test of the
 * whole registry asks for. Above this one, a name on several lines is taller
 * than its slot.
 */
const TALLEST = 1.6;

/**
 * A frame with the hand-drawn lines written where they are painted. The
 * reader of such lines takes them as they are written, without the groups
 * around them that move them.
 */
function _getMarkupInPlace(markup: string): string {
  const moves = [{ x: 0, y: 0 }];
  return markup.replaceAll(
    /<(\/?)g\b([^>]*)>|<path d="(M[^"a-zHVZ]*)"/g,
    (tag: string, closing: string, attributes = "", d?: string) => {
      const { x, y } = moves[moves.length - 1];
      if (d !== undefined) {
        let isX = false;
        const moved = d.replaceAll(/-?[\d.]+(?:e-?\d+)?/g, (value) => {
          isX = !isX;
          return String(Number(value) + (isX ? x : y));
        });
        return `<path d="${moved}"`;
      }
      if (closing) {
        moves.pop();
        return tag;
      }
      const [, dx = "0", dy = "0"] =
        attributes.match(/translate\(([-.\de]+) ([-.\de]+)\)/) ?? [];
      moves.push({ x: x + Number(dx), y: y + Number(dy) });
      return tag;
    },
  );
}

LUNCH_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or food: ${name}`, () => {
    const input = LUNCH_INPUTS[name];
    const names = new Set(
      /* oxlint-disable-next-line avandar/property-helper-callbacks --
         `prop` cannot type a union of array types. */
      input.plannedComponents.map(({ label }) => {
        return label;
      }),
    );
    getPaintThemesForInput(name).forEach((themeName) => {
      const { lineHeight = 1 } =
        lunchStage.getTheme(themeName).semantic.text.graphic.data;
      const isTall = lineHeight > TALLEST;
      [14, 41, 53, 69, 87, 96, 150].forEach((frame) => {
        const markup = drawLunch({ frame, input, themeName });
        const clashes = listWordClashes({
          markup: getMarkupWithoutHandDrawnLines(markup),
          isMark: ({ data }) => {
            return [
              "data-learner-figure",
              "data-served-component",
              "data-empty-slot",
              "data-plan-symbol",
              "data-serving-utensil",
              "data-missing-sample",
            ].some((mark) => {
              return data[mark] !== undefined;
            });
          },
        });
        assert.deepEqual(
          clashes.filter((clash) => {
            const isOfName = clash.split('"').some((part) => {
              return names.has(part);
            });
            return !isTall || !isOfName;
          }),
          [],
          `${themeName} f${frame}`,
        );
        const struck = listStruckWords(_getMarkupInPlace(markup));
        assert.deepEqual(struck, [], `${themeName} f${frame}`);
      });
    });
  });
});
