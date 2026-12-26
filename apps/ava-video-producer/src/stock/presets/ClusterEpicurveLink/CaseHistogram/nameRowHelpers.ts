import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import {
  getLeastBottomFromLayout,
  LEAST_LINE_HEIGHT,
} from "../../../primitives/LabelInRoom/getLeastBottomFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import { DAY_NAMES, UNKNOWN_NAME } from "../clusterPlaces.constants";
import { getNumBreaks } from "./getNumBreaks";
import { getNameWidth, getNameWidthInColumn } from "./nameWidthHelpers";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ChartColumn } from "../clusterScene/getChartFromInput";

/** What two names side by side always leave free between them. */
export const LEAST_GAP = 2;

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

/** All names of the chart as they could stand. */
export type NameRows = {
  /** The days, then the unknown cases. */
  rooms: NameRoom[];
  /** How often a day is broken inside a word. */
  dayBreaks: number;
  /** How often the name of the unknown cases is. */
  unknownBreaks: number;
  /** From the first line of any day to the last one. */
  numLines: number;
};

/** The columns, and how their names are set. */
export type NameOptions = {
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
  /** How much lower than usual the names start. */
  drop: number;
  /** The columns of all days, then the one of the unknown cases. */
  columns: readonly ChartColumn[];
};

type RowOptions = NameOptions &
  Readonly<{
    /** What two days leave free between them. */
    gap: number;
    /** What the last day leaves free before the name of the unknown cases. */
    lastGap: number;
  }>;

/** The room of a name, or none if its lines cannot be that narrow. */
function _getRooms({
  options,
  column,
  width: most,
}: Readonly<{
  options: NameOptions;
  column: ChartColumn;
  /** How wide its painted lines may be. */
  width: number;
}>): NameRoom[] {
  const { role, fontSize, drop } = options;
  const { binId, label: text, x } = column;
  const { y, bottom, maxLines } = binId === null ? UNKNOWN_NAME : DAY_NAMES;
  const name = { role, fontSize, text, maxLines };
  const width = getNameWidthInColumn({ ...name, width: most });
  return width === undefined
    ? []
    : [{ text, x, y: y + drop, width, maxLines, bottom }];
}

/** The lines of a name in its room, or undefined if it has no room for them. */
function _getLayout({
  options: { role, fontSize },
  room: { text, width, maxLines, y, bottom },
}: Readonly<{ options: NameOptions; room: NameRoom }>):
  | StockTextLayout
  | undefined {
  // `ColumnName` moves letters closer before it splits or refuses a name.
  const { letterSpacing: _letterSpacing, ...unspaced } = role;
  const label = { role: unspaced, fontSize, text, width, maxLines };
  const layout = getRoomyLabelLayout(label);
  // The first baseline of a measured label is one type size down.
  return layout && y - fontSize + getLeastBottomFromLayout(layout) <= bottom
    ? layout
    : undefined;
}

/** The names as they stand, or undefined if one of them has no room. */
function _getRows({
  options,
  rooms,
  numUpper,
}: Readonly<{
  options: NameOptions;
  rooms: NameRoom[];
  /** The lines above every other day, or none if all stand in one row. */
  numUpper: number;
}>): NameRows | undefined {
  const layouts = rooms.flatMap((room) => {
    return _getLayout({ options, room }) ?? [];
  });
  if (layouts.length < options.columns.length) {
    return undefined;
  }
  const breaks = layouts.map(getNumBreaks);
  return {
    rooms,
    dayBreaks: breaks.slice(0, -1).reduce((total, numBreaks) => {
      return total + numBreaks;
    }, 0),
    unknownBreaks: breaks[breaks.length - 1],
    numLines: Math.max(
      ...layouts.slice(0, -1).map((layout, index) => {
        const numAbove = index % 2 === 0 ? 0 : numUpper;
        return numAbove + getTextLinesFromLayout(layout).length;
      }),
    ),
  };
}

/** Every name in the width of its own column. */
export function getOneRow({
  gap,
  lastGap: _lastGap,
  ...options
}: Readonly<RowOptions>): NameRows | undefined {
  const rooms = options.columns.flatMap((column) => {
    // The room before the unknown cases sets their name apart as well.
    const ownGap = column.binId === null ? LEAST_GAP : gap;
    return _getRooms({ options, column, width: column.width - ownGap });
  });
  return _getRows({ options, rooms, numUpper: 0 });
}

/** The days but the last one in two columns, all of them still in one row. */
function _getWideDays({ gap, ...options }: Readonly<RowOptions>): NameRoom[] {
  return options.columns.slice(0, -2).flatMap((column) => {
    const width = Math.min(
      2 * column.width - gap,
      2 * (column.x - DAY_NAMES.left),
    );
    return _getRooms({ options, column, width });
  });
}

/** The last day and the unknown cases, which share the room between them. */
function _getSharedRooms({
  gap,
  lastGap,
  unknownWidth,
  ...options
}: Readonly<RowOptions & Readonly<{ unknownWidth: number }>>): NameRoom[] {
  const [last, unknown] = options.columns.slice(-2);
  const free = 2 * (unknown.x - last.x - lastGap) - unknownWidth;
  const width = Math.min(2 * last.width - gap, free);
  return [
    ..._getRooms({ options, column: last, width }),
    ..._getRooms({ options, column: unknown, width: unknownWidth }),
  ];
}

/** Every other day one row lower, right under the lines of the others. */
function _getStaggeredRows({
  options,
  rooms,
}: Readonly<{ options: NameOptions; rooms: NameRoom[] }>):
  | NameRows
  | undefined {
  const isUpper = rooms.map((_, index) => {
    return index % 2 === 0 && index < rooms.length - 1;
  });
  const numUpper = Math.max(
    ...rooms.map((room, index) => {
      const layout = isUpper[index] && _getLayout({ options, room });
      return layout ? getTextLinesFromLayout(layout).length : 0;
    }),
  );
  const rise = numUpper * LEAST_LINE_HEIGHT * options.fontSize;
  const placed = rooms.map((room, index) => {
    return isUpper[index] || index === rooms.length - 1
      ? room
      : { ...room, y: room.y + rise };
  });
  const rows = _getRows({ options, rooms: placed, numUpper });
  // The lines of an upper name end above the letters of the lower ones.
  const ended = placed.map((room, index) => {
    const bottom = room.y + rise - options.fontSize;
    return isUpper[index] ? { ...room, maxLines: numUpper, bottom } : room;
  });
  return rows && { ...rows, rooms: ended };
}

/**
 * Every other name one row lower, so that each has the width of two columns.
 * Once for each share of the room between the last day and the unknown cases
 * that their name may take, the widest first.
 */
export function getTwoRows(options: Readonly<RowOptions>): NameRows[] {
  const days = _getWideDays(options);
  return UNKNOWN_NAME.widths.flatMap((unknownWidth) => {
    const shared = _getSharedRooms({ ...options, unknownWidth });
    return _getStaggeredRows({ options, rooms: [...days, ...shared] }) ?? [];
  });
}

/** Every name in its own column, a little wider if that does not hold it. */
export function getLeastRooms({
  role,
  fontSize,
  drop,
  columns,
}: Readonly<NameOptions>): NameRoom[] {
  return columns.map(({ binId, label: text, x, width: column }) => {
    const { y, bottom, maxLines } = binId === null ? UNKNOWN_NAME : DAY_NAMES;
    const width = column - LEAST_GAP;
    return {
      ...{ text, x, y: y + drop, bottom, maxLines },
      width: getNameWidth({ role, fontSize, text, width, maxLines }),
    };
  });
}
