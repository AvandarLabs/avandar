import { getTypeMetrics, HEADING_GAP, STAGE } from "./layout/layout.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type {
  LabelSpan,
  RowLayout,
  SourceLine,
  TableLayout,
  ValueBox,
} from "./layout/layout.types";
import type { TravelingWidths } from "./measureTravelingWidths";

type RowOptions = {
  widths: TravelingWidths;
  blockIndex: number;
  fontSize: FitTextSize;
  rowHeight: number;
  table: TableLayout["table"];
  ordinalWidth: number;
  /** The height that the names of section and row share with the values. */
  middle: number;
};

/** Where a line's own words start, right of the name of its field. */
export function getLineWordsX({
  widths: { fields },
  fieldIndex,
  isMissing,
  fontSize,
}: Readonly<{
  widths: TravelingWidths;
  fieldIndex: number;
  isMissing: boolean;
  fontSize: FitTextSize;
}>): number {
  const { gap, boxPad } = getTypeMetrics(fontSize);
  return STAGE.left + fields[fieldIndex].width + gap + (isMissing ? boxPad : 0);
}

/** A box around words on one line, and the room that keeps them on it. */
function _getLineBox({
  x,
  span: { width, roomWidth },
  middle,
  fontSize,
}: Readonly<{
  x: number;
  span: LabelSpan;
  middle: number;
  fontSize: FitTextSize;
}>): ValueBox {
  const { half, boxPad } = getTypeMetrics(fontSize);
  const [top, bottom] = [middle - half, middle + half];
  return {
    ...{ x: x - boxPad, width: width + 2 * boxPad, top, bottom },
    words: { x, width: roomWidth, top, bottom },
  };
}

/** The lines of a section, each with the name of its field first. */
function _getLines({
  widths,
  blockIndex,
  fontSize,
  middle,
}: Readonly<RowOptions>): SourceLine[] {
  const { half, pitch } = getTypeMetrics(fontSize);
  const { values } = widths.blocks[blockIndex];
  return values.map(({ isMissing, ...span }, fieldIndex) => {
    const lineMiddle = middle + HEADING_GAP + (fieldIndex + 1) * pitch;
    return {
      label: {
        x: STAGE.left,
        width: widths.fields[fieldIndex].roomWidth,
        top: lineMiddle - half,
        bottom: lineMiddle + half,
      },
      value: _getLineBox({
        x: getLineWordsX({ widths, fieldIndex, isMissing, fontSize }),
        span,
        middle: lineMiddle,
        fontSize,
      }),
    };
  });
}

/** A section and its row, when every value has a free way between them. */
export function getTravelingRow(options: Readonly<RowOptions>): RowLayout {
  const { widths, blockIndex, fontSize, rowHeight, middle } = options;
  const { ordinalWidth, table } = options;
  const { half, cellPad } = getTypeMetrics(fontSize);
  const { heading, tag, values } = widths.blocks[blockIndex];
  const [top, bottom] = [middle - half, middle + half];
  const width = heading.roomWidth;
  const cellsX = table.left + table.nameWidth + cellPad;
  return {
    middle,
    heading: { x: STAGE.left + ordinalWidth, width, top, bottom },
    name: { x: table.left + cellPad + ordinalWidth, width, top, bottom },
    tag,
    top: middle - rowHeight / 2,
    bottom: middle + rowHeight / 2,
    lines: _getLines(options),
    cells: values.map((span, fieldIndex) => {
      const x = cellsX + fieldIndex * table.columnWidth;
      return _getLineBox({ x, span, middle, fontSize });
    }),
  };
}
