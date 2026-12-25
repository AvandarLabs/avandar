import assert from "node:assert/strict";
import test from "node:test";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getMarkupWithoutHandDrawnLines,
  listStruckWords,
} from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  drawReading,
  getPaintThemesForInput,
  READING_INPUT_NAMES,
  READING_INPUTS,
} from "./readingStage";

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

/** A frame without the turning page, which the badge of a book covers. */
function _getMarkupWithoutPageTurns(markup: string): string {
  return markup.replace(
    /<g data-page-turn="[^"]*">.*?(?=<g data-book-key)/g,
    "",
  );
}

READING_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or readers: ${name}`, () => {
    const input = READING_INPUTS[name];
    getPaintThemesForInput(name).forEach((themeName) => {
      [14, 42, 69, 101, 119, 134, 150].forEach((frame) => {
        const markup = _getMarkupWithoutPageTurns(
          drawReading({ frame, input, themeName }),
        );
        const clashes = listWordClashes({
          markup: getMarkupWithoutHandDrawnLines(markup),
          isMark: ({ data }) => {
            return [
              "data-reader-figure",
              "data-reading-hand",
              "data-reading-shelf",
              "data-reading-seat",
            ].some((mark) => {
              return data[mark] !== undefined;
            });
          },
        });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
        const struck = listStruckWords(_getMarkupInPlace(markup));
        assert.deepEqual(struck, [], `${themeName} f${frame}`);
      });
    });
  });
});
