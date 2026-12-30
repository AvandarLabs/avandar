import { propEq } from "@avandar/utils";
import { ROSTER_EDGES } from "./ClinicRoster/rosterPlaces.constants";
import {
  getSitePlacesFromSites,
  type SitePlace,
} from "./getSitePlacesFromSites";
import type { Input } from "./MobileClinicRelocation.schema";

/** Where someone with a slot stands until it is known whose slot is whose. */
type WaitingPlace = {
  /** The row of the roster they come in with. */
  row: number;
  y: number;
};

/** One person with a slot. */
export type Booking = {
  /** The person's position in the input. */
  person: number;
  /** The slot's position in the input. */
  slot: number;
  slotId: string;
  /** What the tags of the slot and the person both say. */
  number: number;
  waiting: WaitingPlace;
};

/** One person without a slot. */
type UnbookedPlace = {
  /** The person's position in the input. */
  person: number;
  /** The row of the roster they stand in, for their cue. */
  row: number;
  column: RosterColumn;
  y: number;
};

/** The column of the slots, and the one of the people beside them. */
export type RosterColumn = "slots" | "people";

/** Where the rows of the roster stand. */
export type RosterLayout = {
  /** The height every row has to itself. */
  pitch: number;
  numRows: number;
  /** The middle of each slot's row, which its person shares. */
  slotYs: number[];
  /** Everyone with a slot, in the order of the slots. */
  bookings: Booking[];
  unbooked: UnbookedPlace[];
  /** The line over the people without a slot. */
  dividerY: number;
};

/** Where everything in the picture stands. */
export type ClinicLayout = {
  sites: [SitePlace, SitePlace];
  roster: RosterLayout;
};

const ROWS = {
  top: ROSTER_EDGES.top,
  height: ROSTER_EDGES.bottom - ROSTER_EDGES.top,
  mostPitch: 56,
};
/** The free space between the slots and the people without one. */
const GROUP_GAP = 18;
/** More people without a slot than this stand in two columns. */
const MOST_IN_ONE_COLUMN = 4;

/**
 * People wait between two rows, so that nobody is read as having a slot before
 * the clinic is there. They wait in the order of their slots, so that nobody
 * crosses anyone else on the way. In a full roster there is one person more
 * than there is space between rows, and everyone waits in their own row.
 */
function _getWaitingRow({
  index,
  numBooked,
  numSlots,
}: Readonly<{ index: number; numBooked: number; numSlots: number }>): number {
  if (numBooked === numSlots) {
    return index;
  }
  const last = numSlots - 2;
  const share = numBooked === 1 ? 0.5 : index / (numBooked - 1);
  return Math.round(share * last) + 0.5;
}

function _getBookings({
  input: { slots, people },
  getRowY,
}: Readonly<{
  input: Readonly<Input>;
  getRowY: (row: number) => number;
}>): Booking[] {
  const booked = slots.flatMap(({ id }, slot) => {
    const person = people.findIndex(propEq("slotId", id));
    return person < 0 ? [] : [{ person, slot, slotId: id, number: slot + 1 }];
  });
  return booked.map((booking, index) => {
    const row = _getWaitingRow({
      index,
      numBooked: booked.length,
      numSlots: slots.length,
    });
    return {
      ...booking,
      waiting: { row: Math.floor(row), y: getRowY(row) },
    };
  });
}

function _getUnbookedPlaces({
  people,
  firstRow,
  getRowY,
}: Readonly<{
  /** The positions of the people without a slot. */
  people: readonly number[];
  firstRow: number;
  getRowY: (row: number) => number;
}>): UnbookedPlace[] {
  const isOneColumn = people.length <= MOST_IN_ONE_COLUMN;
  const numRows = _getNumUnbookedRows(people.length);
  return people.map((person, index) => {
    const isInSlots = !isOneColumn && index < numRows;
    const row = firstRow + (index % numRows);
    return {
      person,
      row,
      column: isInSlots ? "slots" : "people",
      y: getRowY(row),
    };
  });
}

function _getNumUnbookedRows(numPeople: number): number {
  return numPeople <= MOST_IN_ONE_COLUMN ? numPeople : Math.ceil(numPeople / 2);
}

function _getRosterLayout(input: Readonly<Input>): RosterLayout {
  const { slots, people } = input;
  const unbooked = people.flatMap(({ slotId }, index) => {
    return slotId === null ? [index] : [];
  });
  const numRows = slots.length + _getNumUnbookedRows(unbooked.length);
  const gap = unbooked.length > 0 ? GROUP_GAP : 0;
  const pitch = Math.min(ROWS.mostPitch, (ROWS.height - gap) / numRows);
  const getRowY = (row: number): number => {
    const offset = row >= slots.length ? gap : 0;
    return ROWS.top + (row + 0.5) * pitch + offset;
  };
  return {
    pitch,
    numRows,
    slotYs: slots.map((_, row) => {
      return getRowY(row);
    }),
    bookings: _getBookings({ input, getRowY }),
    unbooked: _getUnbookedPlaces({
      people: unbooked,
      firstRow: slots.length,
      getRowY,
    }),
    dividerY: ROWS.top + slots.length * pitch + gap / 2,
  };
}

/**
 * Where everything in `MobileClinicRelocation` stands. Each slot has a row of
 * the roster, and whoever has it ends up in that row, so a pair is read
 * straight across as well as by its number. People without a slot stand in a
 * group of their own under all slots, in two columns if there are many.
 */
export function getClinicLayoutFromInput(input: Readonly<Input>): ClinicLayout {
  return {
    sites: getSitePlacesFromSites(input.sites),
    roster: _getRosterLayout(input),
  };
}
