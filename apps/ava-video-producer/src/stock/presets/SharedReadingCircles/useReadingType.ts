import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getColumnWidth } from "./readingPlaces.constants";
import { useGroupType } from "./useGroupType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./SharedReadingCircles.schema";

/** One size each for the totals, all headings and titles, and small print. */
export type ReadingType = {
  total: RoomyType;
  heading: RoomyType;
  /** The count of a table. */
  count: RoomyType;
  /** The numbers of its readers. */
  readers: RoomyType;
  note: RoomyType;
  caption: RoomyType;
};

/** The room of a book's number beside its title. */
export const TITLE_KEY_ROOM = 24;

/** The narrowest column and the least height that each of them gets. */
const ROOMS = {
  total: { width: 30, maxLines: 1, y: 0, bottom: 12 },
  head: { width: 380, maxLines: 2, y: 0, bottom: 24 },
  readers: { width: 820, maxLines: 1, y: 0, bottom: 6 },
  title: { maxLines: 3, y: 0, bottom: 40 },
  name: { width: 196, maxLines: 2, y: 0, bottom: 20 },
  passage: { maxLines: 3, y: 0, bottom: 34 },
  caption: { width: 820, maxLines: 1, y: 0, bottom: 8 },
};

/** The sizes of all words, so that alike things look alike. */
export function useReadingType(input: Readonly<Input>): ReadingType {
  const { books, caption, labels, learners, startingShelf: shelf } = input;
  const width = getColumnWidth({ shelf, numTables: books.length });
  return {
    ...useGroupType(input),
    total: useRoomyType({
      step: "2xl",
      rooms: [{ ...ROOMS.total, text: String(learners.length) }],
    }),
    heading: useRoomyType({
      step: "xs",
      rooms: [
        { ...ROOMS.head, text: labels.books },
        { ...ROOMS.head, text: labels.class },
        { ...ROOMS.readers, text: labels.readers },
        ...books.map(({ label }) => {
          const titleWidth = width - TITLE_KEY_ROOM;
          return { ...ROOMS.title, width: titleWidth, text: label };
        }),
      ],
    }),
    note: useRoomyType({
      step: "3xs",
      rooms: [
        ...learners.map(({ label }) => {
          return { ...ROOMS.name, text: label };
        }),
        ...books.map(({ pageLabel }) => {
          return { ...ROOMS.passage, width, text: pageLabel };
        }),
      ],
    }),
    caption: useRoomyType({
      step: "3xs",
      rooms: [{ ...ROOMS.caption, text: caption }],
    }),
  };
}
