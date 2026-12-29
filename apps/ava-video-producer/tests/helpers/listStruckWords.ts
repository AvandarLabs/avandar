import { getWordsFromMarkup } from "../../src/stock/presets/GroupedValuePicker/__tests__/listWordClashes";
import {
  isOverlapping,
  type Box,
} from "../../src/stock/presets/PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getHandDrawnInkFromMarkup } from "../../src/stock/primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import { prop } from "@avandar/utils";

/** The outlines a hand-drawn theme paints, as `getHandDrawnInkFromMarkup`. */
const HAND_DRAWN = /<path d="M[^"a-zHVZ]*" stroke="#[^"]*"[^>]*><\/path>/g;
const NUM_CURVE_PARTS = 8;

/** A frame without the outlines that `listStruckWords` looks at. */
export function getMarkupWithoutHandDrawnLines(markup: string): string {
  return markup.replaceAll(HAND_DRAWN, "");
}

/** Small boxes along the curves of all hand-drawn lines of a frame. */
function _getInkAlongLines(markup: string): Box[] {
  return getHandDrawnInkFromMarkup(markup).flatMap(({ points, left }) => {
    const reach =
      Math.min(
        ...points.map(prop("x")),
      ) - left;
    return Array.from({ length: (points.length - 1) / 3 }, (_, curve) => {
      const ends = points.slice(curve * 3, curve * 3 + 4);
      return Array.from({ length: NUM_CURVE_PARTS + 1 }, (_part, part) => {
        const at = part / NUM_CURVE_PARTS;
        const shares = [
          (1 - at) ** 3,
          3 * at * (1 - at) ** 2,
          3 * at ** 2 * (1 - at),
          at ** 3,
        ];
        const getAlong = (axis: "x" | "y"): number => {
          return ends.reduce((sum, end, index) => {
            return sum + end[axis] * shares[index];
          }, 0);
        };
        const [x, y] = [getAlong("x"), getAlong("y")];
        return {
          left: x - reach,
          right: x + reach,
          top: y - reach,
          bottom: y + reach,
        };
      });
    }).flat();
  });
}

/**
 * The words of a frame that a hand-drawn line runs through. The boxes around
 * whole curves reach much farther than the lines do, for example into a ring
 * around a number, so this looks along the lines themselves.
 */
export function listStruckWords(markup: string): string[] {
  const ink = _getInkAlongLines(markup);
  return getWordsFromMarkup(markup).flatMap((word) => {
    const isStruck = ink.some((box) => {
      return isOverlapping(box, word);
    });
    return isStruck ? [word.label] : [];
  });
}
