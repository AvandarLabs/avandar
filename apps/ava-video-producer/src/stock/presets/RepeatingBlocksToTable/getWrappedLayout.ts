import { getWrappedNeeds } from "./getWrappedNeeds";
import { getWrappedRow } from "./getWrappedRow";
import { getTypeMetrics, STAGE } from "./layout/layout.constants";
import {
  CARD_PAD,
  getWrappedColumnWidth,
  NAME_WIDTH,
  SECTION_WIDTH,
  TABLE_LEFT,
} from "./wrappedLayout.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { WrappedNeeds } from "./getWrappedNeeds";
import type { TableLayout } from "./layout/layout.types";
import type { LabelMeasure } from "./makeLabelMeasure";
import type { Input } from "./RepeatingBlocksToTable.schema";

type LayoutOptions = {
  input: Input;
  fontSize: FitTextSize;
  measure: LabelMeasure;
  /** Whether no smaller size is left, so that all words get what there is. */
  isSmallest: boolean;
};

/** Where the heads and the rows stand from top to bottom. */
type Heights = {
  headTop: number;
  headHeight: number;
  rowHeight: number;
  fieldHeight: number;
  /** From one section to the next. */
  step: number;
};

/** The most a row of the table can be high, by the number of sections. */
const HIGHEST_ROWS: Readonly<Record<number, number>> = { 2: 110, 3: 72 };
const HIGHEST_HEADS = 56;
/** Between the last line of a section and the name of the next one. */
const SECTION_GAP = 6;
/** The room above the heads in which a caption can stand. */
const CAPTION_HEIGHT = 36;

/** The heights at this type size, or undefined if a smaller one is better. */
function _getHeights({
  input: { blocks, fields },
  fontSize,
  isSmallest,
  needs,
}: Readonly<LayoutOptions & { needs: WrappedNeeds }>): Heights | undefined {
  const { half } = getTypeMetrics(fontSize);
  const highestRow = HIGHEST_ROWS[blocks.length];
  const headHeight = Math.min(HIGHEST_HEADS, needs.headHeight);
  const rowHeight = Math.min(highestRow, Math.max(needs.rowHeight, 4 * half));
  const least = STAGE.top + headHeight + rowHeight / 2;
  const mostStep = (STAGE.bottom + SECTION_GAP + half - least) / blocks.length;
  const mostFieldHeight = (mostStep - SECTION_GAP - 2 * half) / fields.length;
  const isFitting =
    needs.isWhole &&
    needs.headHeight <= HIGHEST_HEADS &&
    needs.rowHeight <= highestRow &&
    needs.fieldHeight <= mostFieldHeight;
  if (!isFitting) {
    return isSmallest
      ? {
          ...{ headTop: STAGE.top, headHeight, rowHeight },
          ...{ fieldHeight: mostFieldHeight, step: mostStep },
        }
      : undefined;
  }
  const { fieldHeight } = needs;
  const sectionHeight = 2 * half + fields.length * fieldHeight;
  const step = Math.min(
    mostStep,
    Math.max(sectionHeight + 4 * SECTION_GAP, rowHeight + SECTION_GAP),
  );
  const headTop = STAGE.top + ((mostStep - step) * blocks.length) / 3;
  return { headTop, headHeight, rowHeight, fieldHeight, step };
}

/** Where the captions of the sections and of the table stand. */
function _getCaptions({
  headTop,
  firstSectionTop,
}: Readonly<{
  headTop: number;
  firstSectionTop: number;
}>): TableLayout["captions"] {
  const top = headTop - CAPTION_HEIGHT;
  return {
    source: {
      ...{ x: STAGE.left, width: SECTION_WIDTH, top },
      bottom: firstSectionTop - 2,
    },
    result: {
      ...{ x: TABLE_LEFT, width: STAGE.right - TABLE_LEFT, top },
      bottom: headTop - 3,
    },
  };
}

/**
 * The layout for words that are too wide to travel. Sections and table each
 * have a fixed width, and long words take several lines there. Undefined when
 * something does not fit at this type size and there is a smaller one.
 */
export function getWrappedLayout(
  options: Readonly<LayoutOptions>,
): TableLayout | undefined {
  const { input, fontSize, measure } = options;
  const needs = getWrappedNeeds(options);
  const heights = _getHeights({ ...options, needs });
  if (!heights) {
    return undefined;
  }
  const { headTop, headHeight, rowHeight, fieldHeight, step } = heights;
  const headBottom = headTop + headHeight;
  const firstMiddle = headBottom + rowHeight / 2;
  const firstSectionTop = firstMiddle - getTypeMetrics(fontSize).half;
  const columnWidth = getWrappedColumnWidth(input);
  return {
    fontSize,
    tagSize: fontSize,
    isTraveling: false,
    ordinalWidth: needs.ordinalWidth,
    table: { left: TABLE_LEFT, nameWidth: NAME_WIDTH, columnWidth },
    captions: _getCaptions({ headTop, firstSectionTop }),
    heads: {
      top: headTop,
      bottom: headBottom,
      labels: input.fields.map((_, index) => {
        return {
          x: TABLE_LEFT + NAME_WIDTH + index * columnWidth + CARD_PAD,
          width: columnWidth - 2 * CARD_PAD,
          top: headTop + 3,
          bottom: headBottom - 3,
        };
      }),
    },
    rows: input.blocks.map((_, blockIndex) => {
      return getWrappedRow({
        ...{ input, fontSize, measure, needs, blockIndex },
        ...{ rowHeight, fieldHeight },
        middle: firstMiddle + blockIndex * step,
      });
    }),
  };
}
