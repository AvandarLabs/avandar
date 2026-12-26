import { prop } from "@avandar/utils";
import {
  getRoomyLabelLayout,
  getRoomySizes,
  getRoomyTypeFromRooms,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PERSON,
  ROW,
  STAMP,
  STAMP_PADDING,
  WORD_ROOMS,
} from "./attributionLayout.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ActorAttributionSplit.schema";

/** The sizes of words that belong together. */
export type AttributionType = {
  /** Everything outside rows and stamps. */
  words: RoomyType;
  /** The note at the foot of the stage. */
  note: RoomyType;
  /** The names of the people. */
  person: RoomyType;
  /** Entries and accounts in the record. */
  row: RoomyType;
  /** How wide the column of the entries is. */
  entryWidth: number;
  /** The accounts on the stage. */
  stamp: RoomyType;
};

type Column = Readonly<{ width: number; height: number; maxLines: number }>;

/** The size every place on the stage is made for. */
const USUAL_SIZE = 12;
/** How far the first baseline of the smallest words is below their room. */
const ASCENT = 10;

/** The rooms of alike texts, measured from their first baseline down. */
function _makeRooms({
  texts,
  column: { width, height, maxLines },
}: Readonly<{ texts: readonly string[]; column: Column }>) {
  return texts.map((text) => {
    return { text, width, maxLines, y: ASCENT, bottom: height };
  });
}

/** What a row has for its two texts together. */
const TEXT_WIDTH = ROW.right - ROW.left - ROW.between - 2 * STAMP_PADDING;
/** Shares of a row for its entry that are tried, the widest first. */
const ENTRY_SHARES = [0.55, 0.5, 0.45, 0.4, 0.36, 0.33];

/**
 * The size of the rows and the column of their entries: the largest with
 * every text on one line, or else the usual size in two equal columns.
 */
function _getRowType({
  role,
  themeSize,
  accounts,
  entries,
}: Readonly<{
  role: ResolvedTypeStyle;
  themeSize: number;
  accounts: readonly string[];
  entries: readonly string[];
}>): Pick<AttributionType, "row" | "entryWidth"> {
  const candidates = getRoomySizes(themeSize).flatMap((fontSize) => {
    return ENTRY_SHARES.map((share) => {
      return { fontSize, entryWidth: Math.round(TEXT_WIDTH * share) };
    });
  });
  const { fontSize, entryWidth } = candidates.find((candidate) => {
    const fitsOnLine = (
      options: Readonly<{ text: string; width: number }>,
    ): boolean => {
      const line = { role, fontSize: candidate.fontSize, maxLines: 1 };
      return getRoomyLabelLayout({ ...line, ...options }) !== undefined;
    };
    const width = candidate.entryWidth;
    return (
      entries.every((text) => {
        return fitsOnLine({ text, width });
      }) &&
      accounts.every((text) => {
        return fitsOnLine({ text, width: TEXT_WIDTH - width });
      })
    );
  }) ?? { fontSize: USUAL_SIZE, entryWidth: TEXT_WIDTH / 2 };
  return { row: { fontSize, drop: 0 }, entryWidth };
}

type GroupSizer = (group: Parameters<typeof _makeRooms>[0]) => RoomyType;

/** The sizes of the words that stand in rooms of their own. */
function _getWordTypes({
  input,
  role,
  wordSize,
  noteSize,
}: Readonly<{
  input: Input;
  role: ResolvedTypeStyle;
  wordSize: number;
  noteSize: number;
}>): Pick<AttributionType, "words" | "note"> {
  const { example, ...words } = WORD_ROOMS;
  const sizing = { role, usualSize: USUAL_SIZE };
  return {
    words: getRoomyTypeFromRooms({
      ...sizing,
      themeSize: wordSize,
      rooms: Object.entries(words).map(([field, room]) => {
        return { ...room, text: input.copy[field as keyof typeof words] };
      }),
    }),
    note: getRoomyTypeFromRooms({
      ...sizing,
      themeSize: noteSize,
      rooms: [{ ...example, text: input.copy.example }],
    }),
  };
}

/** One size for each group of words, whatever the frame shows of it. */
export function useAttributionType(input: Input): AttributionType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const wordSize = GraphicThemeHooks.useGraphicFontSize("xs");
  const noteSize = GraphicThemeHooks.useGraphicFontSize("3xs");
  const sizing = { role, themeSize: wordSize };
  const getType: GroupSizer = (group) => {
    const rooms = _makeRooms(group);
    return getRoomyTypeFromRooms({ ...sizing, usualSize: USUAL_SIZE, rooms });
  };
  const accounts = input.accounts.map(prop("label"));
  const entries = input.events.map(prop("label"));
  const { name } = PERSON;
  return {
    ..._getWordTypes({ input, role, wordSize, noteSize }),
    ..._getRowType({ ...sizing, accounts, entries }),
    person: getType({
      texts: input.collaborators.map(prop("label")),
      column: { ...name, height: name.bottom - name.y + ASCENT },
    }),
    stamp: getType({
      texts: accounts,
      column: {
        width: STAMP.width - 2 * STAMP_PADDING,
        height: STAMP.height - STAMP_PADDING,
        maxLines: 3,
      },
    }),
  };
}
