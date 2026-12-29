import { prop } from "@avandar/utils";
import {
  getTypeMetrics,
  GUTTER,
  HEADING_GAP,
  STAGE,
} from "./layout/layout.constants";
import { measureTravelingWidths } from "./measureTravelingWidths";
import { getLineWordsX, getTravelingRow } from "./travelingRowHelpers";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TableLayout } from "./layout/layout.types";
import type {
  TravelingOptions,
  TravelingWidths,
} from "./measureTravelingWidths";

type Columns = TableLayout["table"] & { ordinalWidth: number };

/** The least x the table starts at, however short the sections are. */
const LEAST_TABLE_LEFT = 250;
/** Between one section and the row of the next one. */
const ROW_GAP = 8;
/** What a row is higher than the values in it. */
const ROW_PADDING = 12;
/** The most that rows move apart when there is room, as a part of a row. */
const LOOSEST = 0.35;

/** The columns of the table, or undefined if a value has no room in one. */
function _getColumns({
  widths,
  fontSize,
}: Readonly<{ widths: TravelingWidths; fontSize: FitTextSize }>):
  | Columns
  | undefined {
  const { gap, boxPad, cellPad } = getTypeMetrics(fontSize);
  const ordinalWidth = widths.ordinal > 0 ? widths.ordinal + gap : 0;
  const names = widths.blocks.map(({ heading }) => {
    return ordinalWidth + heading.width;
  });
  const ends = widths.blocks.flatMap(({ values }) => {
    return values.map(({ width, isMissing }, fieldIndex) => {
      const x = getLineWordsX({ widths, fieldIndex, isMissing, fontSize });
      return x + width + boxPad;
    });
  });
  const left = Math.max(
    LEAST_TABLE_LEFT,
    GUTTER + Math.max(STAGE.left + Math.max(...names), ...ends),
  );
  const nameWidth = Math.max(...names) + 2 * cellPad;
  const columnWidth = (STAGE.right - left - nameWidth) / widths.fields.length;
  // A value has to pass its neighbors with its box and its section's name.
  const widest = Math.max(
    ...widths.fields.map(prop("width")),
    ...widths.blocks.flatMap(({ tag, values }) => {
      return values.map(({ width }) => {
        return width + gap + tag.width;
      });
    }),
  );
  const widestHead = Math.max(...widths.fields.map(prop("roomWidth")));
  return widest + 2 * cellPad <= columnWidth &&
    widestHead + cellPad <= columnWidth
    ? { left, nameWidth, columnWidth, ordinalWidth }
    : undefined;
}

/** The heights of the rows, or undefined if there is no room for them all. */
function _getHeights({
  fontSize,
  numRows,
  numLines,
}: Readonly<{ fontSize: FitTextSize; numRows: number; numLines: number }>):
  | { headTop: number; headHeight: number; rowHeight: number; step: number }
  | undefined {
  const { half, pitch } = getTypeMetrics(fontSize);
  const rowHeight = 2 * half + ROW_PADDING;
  const headHeight = 2 * half + ROW_GAP;
  const depth = HEADING_GAP + numLines * pitch + half;
  const leastStep = depth + ROW_GAP + rowHeight / 2;
  const height = headHeight + rowHeight / 2 + (numRows - 1) * leastStep + depth;
  const free = STAGE.bottom - STAGE.top - height;
  if (free < 0) {
    return undefined;
  }
  const looser = Math.min(free / numRows, LOOSEST * leastStep);
  const above = (free - (numRows - 1) * looser) / 3;
  return {
    headTop: STAGE.top + above,
    headHeight,
    rowHeight,
    step: leastStep + looser,
  };
}

type GetHeadsOptions = {
  table: TableLayout["table"];
  fontSize: FitTextSize;
  numFields: number;
  top: number;
  bottom: number;
};

/** The heads of the table, one above each column of cells. */
function _getHeads({
  table: { left, nameWidth, columnWidth },
  fontSize,
  numFields,
  top,
  bottom,
}: Readonly<GetHeadsOptions>): TableLayout["heads"] {
  const { cellPad } = getTypeMetrics(fontSize);
  return {
    top,
    bottom,
    labels: Array.from({ length: numFields }, (_, index) => {
      return {
        x: left + nameWidth + index * columnWidth + cellPad,
        width: columnWidth - cellPad,
        top,
        bottom,
      };
    }),
  };
}

/** Where the captions of the sections and of the table stand. */
function _getCaptions({
  left,
  headTop,
  firstSectionTop,
}: Readonly<{
  /** Where the table starts. */
  left: number;
  headTop: number;
  firstSectionTop: number;
}>): TableLayout["captions"] {
  const top = headTop - GUTTER;
  return {
    source: {
      ...{ x: STAGE.left, width: left - GUTTER - STAGE.left, top },
      bottom: firstSectionTop - ROW_GAP,
    },
    result: {
      ...{ x: left, width: STAGE.right - left, top },
      bottom: headTop - ROW_GAP,
    },
  };
}

/**
 * The layout in which every value moves from its line to its cell. A section's
 * name shares the middle of its row, so its lines run on below the row and
 * each value has a free way there, up into its own column.
 *
 * Undefined when some words are too wide at this type size. `useTableLayout`
 * then tries a smaller one.
 */
export function getTravelingLayout(
  options: Readonly<TravelingOptions>,
): TableLayout | undefined {
  const { input, fontSize, tagSize } = options;
  const widths = measureTravelingWidths(options);
  const columns = widths && _getColumns({ widths, fontSize });
  const heights = _getHeights({
    fontSize,
    numRows: input.blocks.length,
    numLines: input.fields.length,
  });
  if (!widths || !columns || !heights) {
    return undefined;
  }
  const { half } = getTypeMetrics(fontSize);
  const { ordinalWidth, ...table } = columns;
  const { headTop, headHeight, rowHeight, step } = heights;
  const headBottom = headTop + headHeight;
  const firstMiddle = headBottom + rowHeight / 2;
  return {
    fontSize,
    tagSize,
    isTraveling: true,
    ordinalWidth,
    table,
    captions: _getCaptions({
      left: table.left,
      headTop,
      firstSectionTop: firstMiddle - half,
    }),
    heads: _getHeads({
      ...{ table, fontSize },
      numFields: input.fields.length,
      top: headTop,
      bottom: headBottom,
    }),
    rows: widths.blocks.map((_, blockIndex) => {
      return getTravelingRow({
        ...{ widths, blockIndex, fontSize, rowHeight, table, ordinalWidth },
        middle: firstMiddle + blockIndex * step,
      });
    }),
  };
}
