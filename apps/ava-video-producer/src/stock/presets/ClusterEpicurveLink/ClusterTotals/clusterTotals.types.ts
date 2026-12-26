import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** One total: its words, its figure, and what is counted. */
export type Total = {
  id: "selected" | "total";
  words: string;
  value: number;
  /** The left edge of the figure. */
  x: number;
  /** The left edge of the words. */
  wordsX: number;
  /** Where words and unit end. */
  right: number;
  /** The field that is counted. */
  countedField: "investigationCaseIds" | "cases";
};

/** The sizes that both totals have in common. */
export type TotalTypes = {
  words: RoomyType;
  figure: RoomyType;
  unit: RoomyType;
};
