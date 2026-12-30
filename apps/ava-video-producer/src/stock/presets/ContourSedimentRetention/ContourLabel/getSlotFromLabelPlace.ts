import { prop } from "@avandar/utils";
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
  /** The other texts of its row, which are set in the same size. */
  peers: readonly string[];
  place: LabelPlace;
  /** The size of the place's type step in the current theme. */
  themeSize: number;
  /** The authored field, for a report that the text does not fit. */
  fieldPath: readonly string[];
  slotId: string;
  role: ResolvedTypeStyle;
  item: string;
};

/** The closest that lines of one text are set to make room. */
const LEAST_LINE_HEIGHT = 1.3;
/** How far letters may paint over and under a baseline, per unit of type. */
const LETTER_REACH = { up: 1, down: 0.3 } as const;

type Candidate = {
  slot: WrappedTextSlot;
  /** Steps from the first line to the last. */
  numGaps: number;
  /** Room for those steps between the kept line and the far edge. */
  room: number;
  /** Whether all of the text fits the place at the closest line height. */
  isFitting: boolean;
  /** Whether no word had to be broken to fit the width. */
  hasWholeWords: boolean;
};

/** The theme's line height, or the closest one if that is closer still. */
function _getLeastLineHeight({
  lineHeight = LEAST_LINE_HEIGHT,
}: Readonly<ResolvedTypeStyle>): number {
  return Math.min(lineHeight, LEAST_LINE_HEIGHT);
}

/** The line the place keeps, moved only as far as type this large needs. */
function _getKeptLine({
  place: { baseline, keeps, top, bottom },
  fontSize,
}: Readonly<{ place: LabelPlace; fontSize: number }>): {
  baseline: number;
  room: number;
} {
  const highest = top + LETTER_REACH.up * fontSize;
  const lowest = bottom - LETTER_REACH.down * fontSize;
  const kept =
    keeps === "first"
      ? Math.max(baseline, highest)
      : Math.min(baseline, lowest);
  return {
    baseline: kept,
    room: keeps === "first" ? lowest - kept : kept - highest,
  };
}

/** The text at one size, with the room its place has for more lines. */
function _getCandidateFromSize({
  options: { place, fieldPath, slotId, role, item },
  text,
  fontSize,
}: Readonly<{ options: Options; text: string; fontSize: number }>): Candidate {
  const { baseline, room } = _getKeptLine({ place, fontSize });
  const slot = getWrappedSlotFromHint({
    text,
    x: place.x,
    y: baseline,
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
  const lines = measured.ok ? getTextLinesFromLayout(measured.value) : [];
  const numGaps = Math.max(1, lines.length) - 1;
  return {
    slot,
    numGaps,
    room,
    isFitting:
      measured.ok && room >= numGaps * fontSize * _getLeastLineHeight(role),
    hasWholeWords: lines.join(" ") === text.trim().split(/\s+/u).join(" "),
  };
}

/**
 * The theme's size, then every smaller one that is still easy to read. A
 * theme that asks for less than that gets the smallest of them.
 */
function _getSizesFromThemeSize(themeSize: number): number[] {
  const largest = Math.max(themeSize, FIT_TEXT_SIZES[0]);
  const smaller = FIT_TEXT_SIZES.filter((size) => {
    return size < largest;
  });
  return [largest, ...smaller.reverse()];
}

/**
 * The text at the theme's own size, or at the largest smaller one its place
 * has room for, and rather smaller than with a word broken in two. All texts
 * of a row fit at that size.
 */
function _getLargestCandidate(options: Readonly<Options>): Candidate {
  const { text, peers, themeSize } = options;
  const sizes = _getSizesFromThemeSize(themeSize);
  const getRow = (fontSize: number) => {
    return [text, ...peers].map((member) => {
      return _getCandidateFromSize({ options, text: member, fontSize });
    });
  };
  const fontSize =
    sizes.find((size) => {
      return getRow(size).every(({ isFitting, hasWholeWords }) => {
        return isFitting && hasWholeWords;
      });
    }) ??
    sizes.find((size) => {
      return getRow(size).every(prop("isFitting"));
    }) ??
    // The smallest size always stands: a text that is too long even then is
    // reported where it paints.
    sizes[sizes.length - 1];
  return _getCandidateFromSize({ options, text, fontSize });
}

/**
 * A text's slot at the largest size its row allows. The theme's line height
 * holds as long as the lines keep off the neighbors. Otherwise they move
 * together, only as far as they need to. Read by `ContourLabel`.
 */
export function getSlotFromLabelPlace(
  options: Readonly<Options>,
): WrappedTextSlot {
  const { place, role } = options;
  const { lineHeight = LEAST_LINE_HEIGHT } = role;
  const { slot, numGaps, room } = _getLargestCandidate(options);
  if (numGaps === 0) {
    return slot;
  }
  const least = _getLeastLineHeight(role);
  const mostLineHeight = room / (numGaps * slot.fontSize);
  const setLineHeight = Math.min(lineHeight, Math.max(least, mostLineHeight));
  const rise = numGaps * slot.fontSize * setLineHeight;
  return {
    ...slot,
    y: place.keeps === "first" ? slot.y : slot.y - rise,
    role: { ...role, lineHeight: setLineHeight },
  };
}
