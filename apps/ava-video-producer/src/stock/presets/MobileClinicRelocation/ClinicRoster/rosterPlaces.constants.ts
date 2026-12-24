import type { RosterColumn } from "../getClinicLayoutFromInput";

type NameColumn = {
  /** The middle of the slot or the person that a name belongs to. */
  markX: number;
  /** Where the name itself starts. */
  nameX: number;
};

/** Where the slots, and the people beside them, stand from left to right. */
export const ROSTER_COLUMNS: Record<RosterColumn, NameColumn> = {
  slots: { markX: 505, nameX: 528 },
  people: { markX: 750, nameX: 762 },
};

/** Where the lines across the roster start and end. */
export const ROSTER_EDGES = {
  /** The left end, level with the slots. */
  left: 490,
  /** The right end, past any person's name. */
  right: 940,
};

/** The middle of the tag before a person with a slot. */
export const PERSON_TAG_X = 726;
/** The side of a numbered tag. */
export const TAG_SIZE = 22;
/** The side of the box that is one slot. */
export const SLOT_SIZE = 30;
