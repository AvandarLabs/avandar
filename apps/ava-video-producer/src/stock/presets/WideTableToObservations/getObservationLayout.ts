import { prop } from "@avandar/utils";
import { getColumns, hasRoomForColumns } from "./columnHelpers";
import { getColumnNeeds } from "./getColumnNeeds";
import {
  CAPTION_GAP,
  CARD_PAD,
  getSidePad,
  HEIGHTS,
  LINE,
  STAGE,
  UNIT_GAP,
} from "./observationLayout/observationLayout.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Column } from "./columnHelpers";
import type { LabelMeasure } from "./makeLabelMeasure";
import type { MeasuredCell } from "./measuredCellHelpers";
import type {
  ObservationLayout,
  ObservationType,
} from "./observationLayout/observationLayout.types";
import type { Input } from "./WideTableToObservations.schema";

type LayoutOptions = {
  input: Input;
  cells: readonly MeasuredCell[];
  type: ObservationType;
  measure: LabelMeasure;
  /** Whether no smaller type is left, so that long labels are wrapped. */
  isSmallest: boolean;
};

type Columns = { table: Column[]; result: Column[] };
type Heights = {
  head: number;
  /** From the top of a measure's head to its unit. */
  unitOffset: number;
  resultHead: number;
  row: number;
};

type HeightMeasure = (
  options: Readonly<{ texts: string[]; fontSize: FitTextSize; column: Column }>,
) => number;

const STAGE_WIDTH = STAGE.right - STAGE.left;
/** What the dashed box around a missing value takes over and under it. */
const BOX_HEIGHT = 8;
/** The highest the heads of the wide table may be, with wrapped labels. */
const MOST_HEAD = 84;
/** The rows of both tables: one for each subject, and one for each cell. */
const NUM_ROWS = 6;

/** The height of a label on some lines. */
function _getTextHeight({
  numLines,
  fontSize,
}: Readonly<{ numLines: number; fontSize: FitTextSize }>): number {
  return (1 + (numLines - 1) * LINE) * fontSize;
}

/** Finds how high the highest of some labels is in a column. */
function _makeHeightMeasure({
  type,
  measure,
}: Readonly<Pick<LayoutOptions, "type" | "measure">>): HeightMeasure {
  return ({ texts, fontSize, column }) => {
    const width = column.width - 2 * getSidePad(type.data);
    const numLines = Math.max(
      ...texts.map((text) => {
        return measure({ text, fontSize, width }).numLines;
      }),
    );
    return _getTextHeight({ numLines, fontSize });
  };
}

/** How high heads and rows have to be around their longest labels. */
function _getNeededHeights({
  input: { subjects, measures },
  type,
  measure,
  columns: { table, result },
}: Readonly<LayoutOptions & { columns: Columns }>): Heights {
  const getHeight = _makeHeightMeasure({ type, measure });
  const { data: fontSize, side } = type;
  const labels = subjects.map(prop("label"));
  const names = measures.map(prop("label"));
  const units = measures.map(prop("unit"));
  const unitOffset =
    CARD_PAD +
    getHeight({ texts: names, fontSize, column: table[1] }) +
    UNIT_GAP;
  const unitHeight = getHeight({
    texts: units,
    fontSize: side,
    column: table[1],
  });
  const row = Math.max(
    fontSize + BOX_HEIGHT,
    getHeight({ texts: labels, fontSize, column: table[0] }),
    getHeight({ texts: labels, fontSize, column: result[0] }),
    getHeight({ texts: names, fontSize, column: result[1] }),
    getHeight({ texts: units, fontSize, column: result[3] }),
  );
  return {
    unitOffset,
    head: Math.min(MOST_HEAD, unitOffset + unitHeight + CARD_PAD),
    resultHead: side + 2 * CARD_PAD,
    row: row + 2 * CARD_PAD,
  };
}

/** Stacks the wide table and its result from the top of the stage down. */
function _getStack({
  type,
  heights: { head, unitOffset, resultHead },
  rowHeight,
  columns,
}: Readonly<{
  type: ObservationType;
  heights: Heights;
  rowHeight: number;
  columns: Columns;
}>): Pick<ObservationLayout, "type" | "captions" | "table" | "result"> {
  const across = { x: STAGE.left, width: STAGE_WIDTH };
  const headTop = STAGE.top + HEIGHTS.caption;
  const headBottom = headTop + head;
  const captionTop = headBottom + 2 * rowHeight + HEIGHTS.gap;
  const resultTop = captionTop + HEIGHTS.caption;
  return {
    type,
    captions: {
      source: { ...across, top: STAGE.top, bottom: headTop - CAPTION_GAP },
      result: {
        ...across,
        top: captionTop,
        bottom: resultTop - CAPTION_GAP,
      },
    },
    table: {
      columns: columns.table,
      head: { top: headTop, bottom: headBottom },
      unitTop: headTop + unitOffset,
      rowHeight,
    },
    result: {
      columns: columns.result,
      head: { top: resultTop, bottom: resultTop + resultHead },
      rowHeight,
    },
  };
}

/**
 * The layout at one type size: the wide table over the rows it becomes, both
 * as wide as the stage. Undefined when a label does not fit on one line and
 * there is a smaller type to try.
 */
export function getObservationLayout(
  options: Readonly<LayoutOptions>,
): ObservationLayout | undefined {
  const { type, isSmallest } = options;
  const { placeWidth, missingWidth, ...needs } = getColumnNeeds(options);
  const table = { needs: needs.table, room: STAGE_WIDTH };
  const result = { needs: needs.result, room: STAGE_WIDTH - placeWidth };
  const isOnOneLine = [table, result].every(hasRoomForColumns);
  if (!isOnOneLine && !isSmallest) {
    return undefined;
  }
  const columns = {
    table: getColumns({ ...table, left: STAGE.left }),
    result: getColumns({ ...result, left: STAGE.left }),
  };
  const heights = _getNeededHeights({ ...options, columns });
  const { caption, gap, count, mostRow } = HEIGHTS;
  const fixed = 2 * caption + gap + count + heights.head + heights.resultHead;
  const rowHeight = Math.min(
    mostRow,
    (STAGE.bottom - STAGE.top - fixed) / NUM_ROWS,
  );
  return heights.row > rowHeight && !isSmallest
    ? undefined
    : {
        ..._getStack({ type, heights, rowHeight, columns }),
        placeWidth,
        missingWidth,
      };
}
