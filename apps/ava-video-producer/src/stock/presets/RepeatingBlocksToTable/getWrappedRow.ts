import { getCellFromFieldId } from "./getCellFromFieldId";
import { getTypeMetrics, STAGE } from "./layout/layout.constants";
import {
  BOX_PAD,
  CARD_PAD,
  getWrappedColumnWidth,
  LINES_PAD,
  NAME_WIDTH,
  SECTION_WIDTH,
  TABLE_LEFT,
} from "./wrappedLayout.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { WrappedNeeds } from "./getWrappedNeeds";
import type {
  Room,
  RowLayout,
  SourceLine,
  ValueBox,
} from "./layout/layout.types";
import type { LabelMeasure } from "./makeLabelMeasure";
import type { Input } from "./RepeatingBlocksToTable.schema";

type RowOptions = {
  input: Input;
  fontSize: FitTextSize;
  measure: LabelMeasure;
  needs: WrappedNeeds;
  blockIndex: number;
  /** The height that the names of section and row share. */
  middle: number;
  rowHeight: number;
  fieldHeight: number;
};

/** What a section says about each field, in the order of the fields. */
function _getTexts({
  input,
  blockIndex,
}: Readonly<Pick<RowOptions, "input" | "blockIndex">>): string[] {
  return input.fields.map(({ id }) => {
    return getCellFromFieldId({ input, blockIndex, fieldId: id }).text;
  });
}

/**
 * A box as wide as the words in it, inside the room they have. Words on
 * several lines take all of the room.
 */
function _getBox({
  room,
  text,
  fontSize,
  measure,
}: Readonly<{
  room: Room;
  text: string;
  fontSize: FitTextSize;
  measure: LabelMeasure;
}>): ValueBox {
  const { half } = getTypeMetrics(fontSize);
  const words = measure({ text, fontSize, width: room.width });
  // Letters that a theme sets far apart can need more room than their line.
  const isOneLine = words?.numLines === 1 && words.width <= room.width;
  const width = isOneLine ? words.width : room.width;
  const middle = (room.top + room.bottom) / 2;
  const highest = (room.bottom - room.top) / 2;
  const reach = isOneLine ? Math.min(half, highest) : highest;
  const linesPad = isOneLine ? 0 : LINES_PAD;
  const [top, bottom] = [middle - reach, middle + reach];
  return {
    ...{ x: room.x - BOX_PAD, width: width + 2 * BOX_PAD, top, bottom },
    words: {
      ...{ x: room.x, width: room.width },
      top: top + linesPad,
      bottom: bottom - linesPad,
    },
  };
}

/** The lines of a section, or two for each field if its words are long. */
function _getLines(options: Readonly<RowOptions>): SourceLine[] {
  const { fontSize, measure, middle, fieldHeight } = options;
  const { isStacked, labelWidths } = options.needs;
  const { half, gap } = getTypeMetrics(fontSize);
  return _getTexts(options).map((text, index) => {
    const top = middle + half + index * fieldHeight;
    const bottom = top + fieldHeight - 1;
    const x = STAGE.left + (isStacked ? 0 : labelWidths[index] + gap + BOX_PAD);
    return {
      label: {
        x: STAGE.left,
        width: SECTION_WIDTH,
        top,
        bottom: isStacked ? top + fontSize + 2 : bottom,
      },
      value: _getBox({
        room: {
          x,
          width: STAGE.left + SECTION_WIDTH - x,
          top: isStacked ? top + fontSize + 3 : top,
          bottom,
        },
        ...{ text, fontSize, measure },
      }),
    };
  });
}

/** A section and its row, when the long words take several lines. */
export function getWrappedRow(options: Readonly<RowOptions>): RowLayout {
  const { input, fontSize, measure, middle, rowHeight } = options;
  const { ordinalWidth } = options.needs;
  const { half } = getTypeMetrics(fontSize);
  const [top, bottom] = [middle - rowHeight / 2, middle + rowHeight / 2];
  const inside = { top: top + BOX_PAD, bottom: bottom - BOX_PAD };
  const columnWidth = getWrappedColumnWidth(input);
  return {
    middle,
    heading: {
      x: STAGE.left + ordinalWidth,
      width: SECTION_WIDTH - ordinalWidth,
      top: middle - half,
      bottom: middle + half,
    },
    name: {
      x: TABLE_LEFT + CARD_PAD + ordinalWidth,
      width: NAME_WIDTH - 2 * CARD_PAD - ordinalWidth,
      ...inside,
    },
    tag: { width: 0, roomWidth: 0 },
    top,
    bottom,
    lines: _getLines(options),
    cells: _getTexts(options).map((text, index) => {
      const x = TABLE_LEFT + NAME_WIDTH + index * columnWidth + CARD_PAD;
      const width = columnWidth - 2 * CARD_PAD;
      return _getBox({
        ...{ text, fontSize, measure },
        room: { x, width, ...inside },
      });
    }),
  };
}
