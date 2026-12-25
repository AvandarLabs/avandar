import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSizeText } from "./getSizeText";
import { TABLE } from "./setbackPlaces.constants";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Plot } from "./getPlotsFromInput";

type RowRooms = {
  name: LabelRoom;
  size: LabelRoom;
  rest: LabelRoom;
  empty: LabelRoom;
  /** One size of type for the row, and one for the words under a size. */
  types: { row: RoomyType; empty: RoomyType };
};

/** From the name of a plot to its sizes, and from line to line. */
const NAME_LINE = 22;
const LINE = 16;
/** The size that the rows are laid out for. */
const USUAL_SIZE = 12;
/** The room under the first baseline of a row. */
const DEPTH = 92;
const MOST_LINES = { size: 3, empty: 4 } as const;

/** How many lines a size takes in its column. */
function useNumLines(text: string): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const layout = getRoomyLabelLayout({
    text,
    width: TABLE.columnWidth,
    role,
    fontSize: USUAL_SIZE,
  });
  return layout ? getTextLinesFromLayout(layout).length : 1;
}

/** The rooms of everything that one row of the table can say. */
export function useRowRooms({
  plot: { label, size, rest, isEmpty },
  y,
  emptyWords,
  hasSizes,
}: Readonly<{
  plot: Plot;
  /** The baseline of the name. */
  y: number;
  /** What the row says if nothing is left. */
  emptyWords: string;
  hasSizes: boolean;
}>): RowRooms {
  const [own, left] = [size, rest].map(getSizeText);
  const numLines = useNumLines(left);
  const sizeY = y + NAME_LINE;
  const column = { width: TABLE.columnWidth, maxLines: MOST_LINES.size };
  // Words under a size leave it no room to grow.
  const bottom = isEmpty ? sizeY + (numLines - 1) * LINE + 5 : y + 60;
  const rooms = {
    name: { text: label, width: TABLE.width, maxLines: 1, y, bottom: y + 5 },
    size: { ...column, text: own, y: sizeY, bottom: y + 60 },
    rest: { ...column, text: left, y: sizeY, bottom },
    empty: {
      text: emptyWords,
      width: TABLE.columnWidth,
      maxLines: MOST_LINES.empty,
      y: hasSizes ? sizeY + numLines * LINE + 2 : sizeY,
      bottom: y + DEPTH,
    },
  };
  const row = useRoomyType({
    step: "3xs",
    rooms: [rooms.name, rooms.size, rooms.rest],
  });
  const empty = useRoomyType({ step: "3xs", rooms: [rooms.empty] });
  return { ...rooms, types: { row, empty } };
}
