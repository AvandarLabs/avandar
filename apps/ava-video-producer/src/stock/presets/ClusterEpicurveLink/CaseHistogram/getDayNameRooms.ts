import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { LEAST_LINE_HEIGHT } from "../../../primitives/LabelInRoom/getLeastBottomFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { DAY_NAMES } from "../clusterPlaces.constants";
import { getNameWidth } from "./getNameWidth";
import { isWholeLayout } from "./isWholeLayout";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ChartColumn } from "../clusterScene/getChartFromInput";

/** What two names side by side leave free between them. */
export const NAME_GAP = 2;

/** Where the name of a column is set. */
export type NameRoom = {
  text: string;
  /** The middle of its column. */
  x: number;
  /** The first baseline. */
  y: number;
  /** What its lines are broken at. */
  width: number;
  maxLines: number;
  bottom: number;
};

type Options = Readonly<{
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
  /** The columns of all days, then the one of the unknown cases. */
  columns: readonly ChartColumn[];
}>;

/** How many lines a name takes, or none if it cannot keep its words whole. */
function _getNumWholeLines({
  role: { letterSpacing: _letterSpacing, ...role },
  fontSize,
  room: { text, width, maxLines },
}: Readonly<{
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
  room: NameRoom;
}>): number | undefined {
  const options = { ...{ fontSize, text, width, maxLines }, role };
  const layout = getRoomyLabelLayout(options);
  return layout && isWholeLayout(layout)
    ? getTextLinesFromLayout(layout).length
    : undefined;
}

/** Every name in the width of its own column. */
function _getOneRow({ role, fontSize, columns }: Options): NameRoom[] {
  const { y, bottom, maxLines } = DAY_NAMES;
  return columns.slice(0, -1).map(({ label: text, x, width: column }) => {
    const width = column - NAME_GAP;
    return {
      ...{ text, x, y, bottom, maxLines },
      width: getNameWidth({ ...{ role, fontSize, text, width }, maxLines }),
    };
  });
}

/**
 * Every other name one row lower, so that each has the width of two columns.
 * Undefined if a word is wider even so, or if there are too many lines.
 */
function _getTwoRows({
  role,
  fontSize,
  columns,
}: Options): NameRoom[] | undefined {
  const { left, y, bottom, maxLines } = DAY_NAMES;
  const unknown = columns[columns.length - 1];
  const right = unknown.x - unknown.width / 2 - NAME_GAP / 2;
  const rooms = columns
    .slice(0, -1)
    .map(({ label: text, x, width: column }) => {
      const width = Math.min(
        2 * column - NAME_GAP,
        2 * (x - left),
        2 * (right - x),
      );
      return {
        ...{ text, x, y, bottom, maxLines },
        width: getNameWidth({ ...{ role, fontSize, text, width }, maxLines }),
      };
    });
  const numLines = rooms.map((room) => {
    return _getNumWholeLines({ role, fontSize, room }) ?? Infinity;
  });
  const [numUpper, numLower] = [0, 1].map((row) => {
    return Math.max(
      ...numLines.filter((_, index) => {
        return index % 2 === row;
      }),
    );
  });
  if (numUpper + numLower > maxLines) {
    return undefined;
  }
  const lowerY = y + numUpper * LEAST_LINE_HEIGHT * fontSize;
  return rooms.map((room, index) => {
    return index % 2 === 0
      ? { ...room, maxLines: numUpper, bottom: lowerY - fontSize }
      : { ...room, maxLines: numLower, y: lowerY };
  });
}

/**
 * The room of each day's name under its own column. The names stand in one
 * row if that keeps their words whole, and else in two. Words are only broken
 * if two rows do not hold them either.
 */
export function getDayNameRooms(options: Options): NameRoom[] {
  const row = _getOneRow(options);
  const { role, fontSize } = options;
  const isWhole = row.every((room) => {
    return _getNumWholeLines({ role, fontSize, room }) !== undefined;
  });
  return isWhole ? row : (_getTwoRows(options) ?? row);
}
