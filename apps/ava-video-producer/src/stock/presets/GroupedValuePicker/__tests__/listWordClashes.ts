import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getPaintedInkFromMarkup,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** One line of painted text and the room its letters take. */
export type Word = Box & { label: string };

/** The sign for a missing value leaves this much of its line free. */
const SIGN_MARGIN = 3;
/** Anything larger than this both ways is an area that words may stand on. */
const LARGEST_MARK = 14;

/** The texts of a frame, each with the box around its letters. */
export function getWordsFromMarkup(markup: string): Word[] {
  return getDrawnStockPaintFromMarkup(markup).texts.map((text) => {
    const box = getLetterBoxFromDrawnText(text);
    const margin = text.label === "∅" ? SIGN_MARGIN : 0;
    return {
      ...box,
      top: box.top + margin,
      bottom: box.bottom - margin,
      label: text.label,
    };
  });
}

function _describe({ left, top, right, bottom }: Box): string {
  return [left, top, right, bottom]
    .map((edge) => {
      return edge.toFixed(1);
    })
    .join(" ");
}

/**
 * Every place where a text of a frame runs into another text, into an edge or
 * a mark, or off the stage. The cards that words stand on are left out, but
 * not their edges.
 */
export function listWordClashes({
  markup,
  isMark = () => {
    return false;
  },
}: Readonly<{
  markup: string;
  /** Marks that are too large to be told from a card. */
  isMark?: (ink: Ink) => boolean;
}>): string[] {
  const words = getWordsFromMarkup(markup);
  const marks = getPaintedInkFromMarkup(markup).filter((ink) => {
    const isArea =
      ink.right - ink.left > LARGEST_MARK &&
      ink.bottom - ink.top > LARGEST_MARK;
    return !isArea || isMark(ink);
  });
  return words.flatMap((word, index) => {
    const { left, top, right, bottom, label } = word;
    const where = `"${label}" ${_describe(word)}`;
    const isOff = left < 0 || top < 0 || right > 960 || bottom > 600;
    const texts = words.slice(index + 1).filter((other) => {
      return isOverlapping(word, other);
    });
    const struck = marks.filter((mark) => {
      return isOverlapping(word, mark);
    });
    return [
      ...(isOff ? [`${where} is off the stage`] : []),
      ...texts.map((other) => {
        return `${where} runs into "${other.label}" ${_describe(other)}`;
      }),
      ...struck.map((mark) => {
        return `${where} runs into a line ${_describe(mark)}`;
      }),
    ];
  });
}
