import { prop } from "@avandar/utils";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import {
  getRoomyLabelLayout,
  getRoomyTypeFromRooms,
  type LabelRoom,
  type RoomyType,
} from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getSnapshotColumn,
  getSnapshotRowHeight,
  SNAPSHOT_TOP,
} from "../snapshotLayoutHelpers";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../PublicationSnapshotSlice.schema";

/** The size both tables are laid out for, and the most lines of a label. */
const USUAL = { size: 12, lines: 4 };
/** From the edge of a cell to its words. */
const INSET = { side: 6, top: 17, bottom: 5 };
/** The first baseline of a column's name, and where its room ends. */
const HEADING = { top: 176, bottom: 232 };
/** The height of capitals, as a share of the type size. */
const CAPITALS = 0.72;

/** The size of some words, and where their first and last lines are. */
export type SnapshotType = {
  type: RoomyType;
  /** The first baseline, from the upper edge of a row or of the stage. */
  baseline: number;
  /** Where the room of the words ends, from the same edge. */
  bottom: number;
};

type Words = Pick<LabelRoom, "text" | "width">;

/** Every different value of either table, and every name of a column. */
function _getWordsFromInput({
  table,
  selection,
  liveEdit,
}: Readonly<Input>): Record<"values" | "names", Words[]> {
  const [narrow, wide] = (["source", "result"] as const).map((side) => {
    const numColumns =
      side === "source" ? table.columns.length : selection.columnIds.length;
    const { width } = getSnapshotColumn({ side, index: 0, numColumns });
    return width - 2 * INSET.side;
  });
  const width = Math.min(narrow, wide);
  const unique = (texts: readonly string[]): string[] => {
    return [...new Set(texts)];
  };
  const toWords = (text: string): Words => {
    return { text, width };
  };
  return {
    names: unique(table.columns.map(prop("label"))).map(toWords),
    values: unique([liveEdit.value, ...table.rows.flatMap(prop("cells"))]).map(
      toWords,
    ),
  };
}

type WordsRoom = {
  words: readonly Words[];
  role: ResolvedTypeStyle;
  themeSize: number;
  /** The first baseline at the usual size. */
  y: number;
  bottom: number;
};

/** The size a group of words has room for, and how far its lines go down. */
function _getTypeFromWords({
  words,
  role,
  themeSize,
  y,
  bottom,
}: Readonly<WordsRoom>): { type: RoomyType; rise: number } {
  const type = getRoomyTypeFromRooms({
    role,
    themeSize,
    usualSize: USUAL.size,
    rooms: words.map((label) => {
      return { ...label, y, bottom, maxLines: USUAL.lines };
    }),
  });
  const rises = words.map((label) => {
    const layout = getRoomyLabelLayout({
      ...label,
      role,
      fontSize: type.fontSize,
    });
    return layout ? getLastBaselineRise(layout) : 0;
  });
  return { type, rise: Math.max(0, ...rises) };
}

/**
 * The type both tables share. Equal rows have their values on one baseline,
 * and the names of the columns end right above the first row.
 */
export function useSnapshotType(
  input: Readonly<Input>,
): Record<"values" | "names", SnapshotType> {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const valueSize = GraphicThemeHooks.useGraphicFontSize("md");
  const nameSize = GraphicThemeHooks.useGraphicFontSize("xs");
  const words = _getWordsFromInput(input);
  const rowHeight = getSnapshotRowHeight(input);
  const room = { y: INSET.top, bottom: rowHeight - INSET.bottom };
  const values = _getTypeFromWords({
    ...{ ...room, role },
    words: words.values,
    themeSize: valueSize,
  });
  const names = _getTypeFromWords({
    role,
    words: words.names,
    themeSize: nameSize,
    y: HEADING.top,
    bottom: HEADING.bottom,
  });
  const capitals = CAPITALS * values.type.fontSize;
  const centered = (rowHeight - values.rise + capitals) / 2;
  const aboveRows = SNAPSHOT_TOP - names.type.fontSize - names.rise;
  return {
    values: {
      type: values.type,
      baseline: Math.max(room.y + values.type.drop, centered),
      bottom: room.bottom,
    },
    names: {
      type: names.type,
      baseline: Math.max(HEADING.top + names.type.drop, aboveRows),
      bottom: HEADING.bottom,
    },
  };
}

/** From the side of a cell to its words. */
export const SNAPSHOT_CELL_INSET = INSET.side;
/** The most lines a value or the name of a column takes. */
export const SNAPSHOT_MOST_LINES = USUAL.lines;
