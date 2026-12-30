import { REUNION_PLACES } from "./reunionPlaces.constants";
import type { Input } from "./VoluntaryFamilyReunion.schema";

/** One person's way, and the turn in which the group sets out. */
type MemberPlace = {
  start: number;
  end: number;
  /** 0 for whoever is nearest to the canopy, who goes first. */
  turn: number;
};

type Meeting = {
  /** Everybody's place, by group and then as the group lists them. */
  places: MemberPlace[][];
  /** The most people who wait for others of their group to set out. */
  lastTurn: number;
  canopy: { left: number; right: number };
};

/** How far the canopy reaches over the outermost places, arms included. */
const OVERHANG = 31;

/**
 * Where everybody waits and where they meet. Nobody passes anybody: the order
 * of the input is the order from left to right, before and after.
 */
export function getMeetingFromInput({ groups }: Readonly<Input>): Meeting {
  const { spacing, canopy, groups: sides } = REUNION_PLACES;
  const [numFirst, numSecond] = groups.map(({ members }) => {
    return members.length;
  });
  const numMembers = numFirst + numSecond;
  const places = groups.map(({ members }, groupIndex) => {
    return members.map((_, index) => {
      const order = groupIndex * numFirst + index;
      return {
        start:
          sides[groupIndex].middle +
          (index - (members.length - 1) / 2) * spacing,
        end: canopy.middle + (order - (numMembers - 1) / 2) * spacing,
        turn: groupIndex === 0 ? members.length - 1 - index : index,
      };
    });
  });
  const halfWidth = ((numMembers - 1) / 2) * spacing + OVERHANG;
  return {
    places,
    lastTurn: Math.max(numFirst, numSecond) - 1,
    canopy: {
      left: canopy.middle - halfWidth,
      right: canopy.middle + halfWidth,
    },
  };
}
