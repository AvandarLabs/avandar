import {
  FIT_TEXT_SIZES,
  getTextLinesFromLayout,
} from "../../../primitives/FitText/wrapTextToLines";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { LabelPlace } from "./contourCopy.constants";

type Options = {
  text: string;
  place: LabelPlace;
  /** The authored field, for a report that the text does not fit. */
  fieldPath: readonly string[];
  slotId: string;
  role: ResolvedTypeStyle;
  item: string;
};

/** The closest that lines of one text are set to make room. */
const LEAST_LINE_HEIGHT = 1.3;
/** What letters may paint around a baseline, per unit of type. */
const LETTER_REACH = { first: 0.3, last: 1 } as const;

type Candidate = {
  slot: WrappedTextSlot;
  /** Steps from the first line to the last, endless if the text overflows. */
  numGaps: number;
  /** The loosest line height that keeps the lines off the neighbor. */
  mostLineHeight: number;
};

/** The text at one size, with the room its place has for that many lines. */
function _getCandidateFromSize({
  options: { text, place, fieldPath, slotId, role, item },
  fontSize,
}: Readonly<{ options: Options; fontSize: number }>): Candidate {
  const slot = getWrappedSlotFromHint({
    text,
    x: place.x,
    y: place.baseline,
    width: place.width,
    maxLines: place.maxLines,
    fontSize,
    item,
    role,
    tokenPath: "text.graphic.data",
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { fieldPath, slotId },
  });
  const measured = getTextFitInsideOwnBounds(slot);
  const numGaps = measured.ok
    ? Math.max(1, getTextLinesFromLayout(measured.value).length) - 1
    : Infinity;
  const room =
    Math.abs(place.edge - place.baseline) -
    LETTER_REACH[place.keeps] * fontSize;
  return { slot, numGaps, mostLineHeight: room / (numGaps * fontSize) };
}

/**
 * A text's slot at the largest size its place has room for, up to the size
 * the place asks for. The theme's line height holds as long as the lines keep
 * off the neighbor at the place's edge. Otherwise they move together, only as
 * far as they need to. Read by `ContourLabel`.
 */
export function getSlotFromLabelPlace(
  options: Readonly<Options>,
): WrappedTextSlot {
  const { place, role } = options;
  const { lineHeight = LEAST_LINE_HEIGHT } = role;
  const least = Math.min(lineHeight, LEAST_LINE_HEIGHT);
  const candidates = FIT_TEXT_SIZES.filter((size) => {
    return size <= place.fontSize;
  })
    .reverse()
    .map((fontSize) => {
      return _getCandidateFromSize({ options, fontSize });
    });
  // The smallest size always stands: a text that is too long even then is
  // reported where it paints.
  const { slot, numGaps, mostLineHeight } =
    candidates.find((candidate) => {
      return candidate.numGaps === 0 || candidate.mostLineHeight >= least;
    }) ?? candidates[candidates.length - 1];
  if (numGaps === 0 || !Number.isFinite(numGaps)) {
    return slot;
  }
  const setLineHeight = Math.min(lineHeight, Math.max(least, mostLineHeight));
  const rise = numGaps * slot.fontSize * setLineHeight;
  return {
    ...slot,
    y: place.keeps === "first" ? place.baseline : place.baseline - rise,
    role: { ...role, lineHeight: setLineHeight },
  };
}
