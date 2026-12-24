import { prop } from "@avandar/utils";
import { getPickerDestinationsFromInput } from "./getPickerDestinationsFromInput";
import { PICKER_CUES } from "./pickerCues.constants";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { PickerDestination } from "./getPickerDestinationsFromInput";
import type { PickerValueGroup } from "./getPickerGroupsFromInput";
import type { Input } from "./GroupedValuePicker.schema";

/** One leg of a trip: the last frame at rest and the frame it ends on. */
type Leg = { from: number; to: number };

/** The way of one copy from its record to its place. */
export type PickerTrip = PickerDestination & {
  /** The top edge of the lane it crosses in, which no other copy uses. */
  laneY: number;
  lift: Leg;
  cross: Leg;
  /** The last leg. It ends on the frame its group counts it. */
  land: Leg;
};

/** The slot of a stack that a copy lands in, and the frame it lands on. */
export type PickerContact = {
  /** The top edge of the slot. */
  y: number;
  frame: number;
};

type Motion = Pick<VideoMotion, "scale" | "scaleStagger">;

/** Copies cross under the records, one lane under the other. */
const LANES = { calculation: 316, mode: 296, pitch: 36 };
/** The bottom edge of the lowest lane that copies of a count cross in. */
export function getPickerLanesBottom(numCopies: number): number {
  return LANES.mode + numCopies * LANES.pitch;
}

/** The legs of a calculation, whose copies all arrive together. */
const CALCULATION_LEGS = { lift: 14, cross: 10, land: 12, mostLand: 16 };
/** The legs of a count, whose copies arrive one after the other. */
const MODE_LEGS = { lift: 10, cross: 7, land: 10 };
/** From one arrival to the next, before and after the theme scales it. */
const ARRIVAL = { step: 3, leastStep: 1, spread: 6 };

/**
 * The order in which the copies of one column land without striking each
 * other: those that go down from the foot up, then those that go up from the
 * top down.
 */
function _getLandingOrder(
  column: ReadonlyArray<PickerDestination & { laneY: number }>,
): number[] {
  const downward = column.filter(({ y, laneY }) => {
    return y >= laneY;
  });
  const upward = column.filter(({ y, laneY }) => {
    return y < laneY;
  });
  return [
    ...downward.sort((one, other) => {
      return other.y - one.y;
    }),
    ...upward.sort((one, other) => {
      return one.y - other.y;
    }),
  ].map(prop("index"));
}

/** All copies in the order they land, as recorded wherever that is possible. */
function _getArrivalOrder(
  copies: ReadonlyArray<PickerDestination & { laneY: number }>,
): number[] {
  const columns = [...new Set(copies.map(prop("x")))].map((x) => {
    return _getLandingOrder(
      copies.filter((copy) => {
        return copy.x === x;
      }),
    );
  });
  return copies.reduce<{ waiting: number[][]; order: number[] }>(
    ({ waiting, order }) => {
      const nextCopy = Math.min(
        ...waiting.flatMap((column) => {
          return column.slice(0, 1);
        }),
      );
      return {
        waiting: waiting.map((column) => {
          return column[0] === nextCopy ? column.slice(1) : column;
        }),
        order: [...order, nextCopy],
      };
    },
    { waiting: columns, order: [] },
  ).order;
}

/** A leg that starts on its cue and is over by the next one. */
function _getLeg({
  from,
  frames,
  motion,
}: Readonly<{ from: number; frames: number; motion: Motion }>): Leg {
  return { from, to: from + Math.min(motion.scale(frames), frames) };
}

function _getCalculationLegs(
  motion: Motion,
): Pick<PickerTrip, "lift" | "cross" | "land"> {
  const { lift, cross, land, mostLand } = CALCULATION_LEGS;
  const crossFrom = PICKER_CUES.copies + lift;
  const landFrom = crossFrom + cross;
  return {
    lift: _getLeg({ from: PICKER_CUES.copies, frames: lift, motion }),
    cross: _getLeg({ from: crossFrom, frames: cross, motion }),
    land: {
      from: landFrom,
      to: landFrom + Math.min(motion.scale(land), mostLand),
    },
  };
}

/** The last leg of each copy of a count, by the order of arrival. */
function _getModeLandings({
  numCopies,
  motion,
}: Readonly<{ numCopies: number; motion: Motion }>): Leg[] {
  const landFrom = PICKER_CUES.copies + MODE_LEGS.lift + MODE_LEGS.cross;
  const lastContact = landFrom + MODE_LEGS.land;
  const step = Math.min(
    // A theme with neither tempo nor stagger gives no number at all here.
    Math.max(motion.scaleStagger(ARRIVAL.step) || 0, ARRIVAL.leastStep),
    ARRIVAL.spread / Math.max(1, numCopies - 1),
  );
  return Array.from({ length: numCopies }, (_, rank) => {
    const to = lastContact - (numCopies - 1 - rank) * step;
    const frames = Math.max(1, motion.scale(MODE_LEGS.land));
    return { from: Math.max(landFrom, to - frames), to };
  });
}

/**
 * The way of every contributing copy. Crossing copies each have a lane of
 * their own, and copies that share a column land in an order that keeps them
 * apart. The last copy of a count lands on the same frame under every theme.
 */
export function getPickerTripsFromInput({
  input,
  groups,
  motion,
}: Readonly<{
  input: Input;
  groups: readonly PickerValueGroup[];
  motion: Motion;
}>): PickerTrip[] {
  const destinations = getPickerDestinationsFromInput({ input, groups });
  if (input.rule !== "most-frequent") {
    return destinations.map((destination) => {
      return {
        ...destination,
        laneY: LANES.calculation + destination.index * LANES.pitch,
        ..._getCalculationLegs(motion),
      };
    });
  }
  // In a shared column the lanes keep the order of the places under them.
  const lanes = [...destinations]
    .sort((one, other) => {
      return one.y - other.y || other.index - one.index;
    })
    .map(prop("index"));
  const copies = destinations.map((destination) => {
    const lane = lanes.indexOf(destination.index);
    return { ...destination, laneY: LANES.mode + lane * LANES.pitch };
  });
  const arrivals = _getArrivalOrder(copies);
  const landings = _getModeLandings({ numCopies: copies.length, motion });
  const { copies: from } = PICKER_CUES;
  return copies.map((copy) => {
    return {
      ...copy,
      lift: _getLeg({ from, frames: MODE_LEGS.lift, motion }),
      cross: _getLeg({
        from: from + MODE_LEGS.lift,
        frames: MODE_LEGS.cross,
        motion,
      }),
      land: landings[arrivals.indexOf(copy.index)],
    };
  });
}
