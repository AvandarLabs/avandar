import { isDefined } from "@avandar/utils";
import { getStackHeight, getTextHeight, SAFE_LINE_HEIGHT } from "./measureText";
import {
  BOTTOM,
  HEADER,
  LABEL_REACH,
  ROLES_GAP,
  ROW_GAP,
} from "./uncertaintyLayout.constants";
import type { AnchorLabel } from "./getAnchorLabels";
import type { MeasuredCopy } from "./measureCopy";

/** A text under the ruler and its values, in reading order. */
type Paragraph = { height: number; preferredTop: number };

/** Heights of everything on the canvas, for one set of texts. */
export type VerticalPlan = {
  rulerY: number;
  /** Where each of the two rows of values starts. */
  rowTops: readonly [number, number];
  /**
   * Where the unit, the interval's name and the interpretation start. End
   * numbers under the ruler share the unit's place.
   */
  paragraphTops: number[];
  /** The line height of every text but the end numbers and the context. */
  lineHeight: number;
};

type Texts = { copy: MeasuredCopy; labels: readonly AnchorLabel[] };
type TextsAtLineHeight = Texts & { lineHeight: number };

/** The ruler's place wherever the texts around it leave it there. */
const RULER_Y = 300;
const PARAGRAPH_GAP = 8;

function _getRowHeight({
  labels,
  row,
  lineHeight,
}: Readonly<{
  labels: readonly AnchorLabel[];
  row: AnchorLabel["row"];
  lineHeight: number;
}>): number {
  const heights = labels
    .filter((label) => {
      return label.row === row;
    })
    .map(({ value, roles }) => {
      return getStackHeight({
        texts: [value, roles],
        gap: ROLES_GAP,
        lineHeight,
      });
    });
  return Math.max(0, ...heights);
}

function _getParagraphs({
  copy,
  lineHeight,
}: Readonly<Omit<TextsAtLineHeight, "labels">>): Paragraph[] {
  const { min, max, isBesideRuler } = copy.axisEnds;
  const endsUnderRuler = isBesideRuler ? [] : [min, max].filter(isDefined);
  return [
    { texts: [copy.unit, ...endsUnderRuler], preferredTop: 416 },
    { texts: [copy.interval], preferredTop: 448 },
    { texts: [copy.interpretation], preferredTop: 526 },
  ].map(({ texts, preferredTop }) => {
    const heights = texts.map((text) => {
      return getTextHeight({ text, lineHeight });
    });
    return { height: Math.max(...heights), preferredTop };
  });
}

function _getParagraphsHeight(paragraphs: readonly Paragraph[]): number {
  return paragraphs.reduce((total, { height }) => {
    return total + PARAGRAPH_GAP + height;
  }, 0);
}

/** How high and how low the ruler can stand between the texts around it. */
function _getRulerRange({
  copy,
  labels,
  lineHeight,
}: Readonly<TextsAtLineHeight>): { highest: number; lowest: number } {
  const [firstRow, secondRow] = ([0, 1] as const).map((row) => {
    return _getRowHeight({ labels, row, lineHeight });
  });
  const rowsHeight = firstRow + (secondRow > 0 ? ROW_GAP + secondRow : 0);
  const titleBottom =
    HEADER.titleY -
    copy.title.fontSize +
    getTextHeight({ text: copy.title, lineHeight });
  const referenceTexts = [copy.referenceLabel, copy.referenceValue];
  const referenceHeight = referenceTexts.some(isDefined)
    ? getStackHeight({ texts: referenceTexts, gap: ROLES_GAP, lineHeight })
    : 0;
  return {
    highest: titleBottom + PARAGRAPH_GAP + referenceHeight + LABEL_REACH,
    lowest:
      BOTTOM -
      _getParagraphsHeight(_getParagraphs({ copy, lineHeight })) -
      rowsHeight -
      LABEL_REACH,
  };
}

/**
 * The theme's line height, unless the texts then need more room than the
 * canvas has. Their lines move together as far as that takes, and never
 * closer than every font allows.
 */
function _getFittingLineHeight({
  lineHeight,
  ...texts
}: Readonly<TextsAtLineHeight>): number {
  const getOverflow = (height: number) => {
    const { highest, lowest } = _getRulerRange({
      ...texts,
      lineHeight: height,
    });
    return highest - lowest;
  };
  const overflow = getOverflow(lineHeight);
  if (overflow <= 0 || lineHeight <= SAFE_LINE_HEIGHT) {
    return lineHeight;
  }
  // The need for room rises at most in a straight line between the two.
  const spare = Math.max(0, -getOverflow(SAFE_LINE_HEIGHT));
  const share = spare / (spare + overflow);
  return SAFE_LINE_HEIGHT + (lineHeight - SAFE_LINE_HEIGHT) * share;
}

/** Tops of the paragraphs: spread out if there is room, else close up. */
function _getParagraphTops({
  paragraphs,
  top,
}: Readonly<{ paragraphs: readonly Paragraph[]; top: number }>): number[] {
  return paragraphs.reduce<{ tops: number[]; bottom: number }>(
    ({ tops, bottom }, { height, preferredTop }, index) => {
      const highest = bottom + PARAGRAPH_GAP;
      const lowest =
        BOTTOM + PARAGRAPH_GAP - _getParagraphsHeight(paragraphs.slice(index));
      const own = Math.max(highest, Math.min(lowest, preferredTop));
      return { tops: [...tops, own], bottom: own + height };
    },
    { tops: [], bottom: top },
  ).tops;
}

/**
 * Divides the canvas between the texts above and below the ruler. The usual
 * places hold wherever the copy leaves room. Long copy first closes up under
 * the ruler, then lifts it, and only then draws its own lines together.
 */
export function getVerticalPlan({
  copy,
  labels,
  lineHeight: themeLineHeight,
}: Readonly<TextsAtLineHeight>): VerticalPlan {
  const lineHeight = _getFittingLineHeight({
    copy,
    labels,
    lineHeight: themeLineHeight,
  });
  const { highest, lowest } = _getRulerRange({ copy, labels, lineHeight });
  const rulerY = Math.min(Math.max(RULER_Y, highest), lowest);
  const firstRowTop = rulerY + LABEL_REACH;
  const firstRowBottom =
    firstRowTop + _getRowHeight({ labels, row: 0, lineHeight });
  const secondRowTop = firstRowBottom + ROW_GAP;
  const secondRowHeight = _getRowHeight({ labels, row: 1, lineHeight });
  return {
    rulerY,
    rowTops: [firstRowTop, secondRowTop],
    paragraphTops: _getParagraphTops({
      paragraphs: _getParagraphs({ copy, lineHeight }),
      top:
        secondRowHeight > 0 ? secondRowTop + secondRowHeight : firstRowBottom,
    }),
    lineHeight,
  };
}
