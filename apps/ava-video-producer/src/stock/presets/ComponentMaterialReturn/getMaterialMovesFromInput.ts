import { Motion } from "../../../motion";
import {
  BENCH,
  getMaterialBoardFromInput,
  getMaterialPlaces,
} from "./getMaterialBoardFromInput";
import { getMaterialItemsFromInput } from "./getMaterialItemsFromInput";
import { getRouteLength } from "./getPointOnRoute";
import { getCarriedRoute, getEmptyRoute } from "./getRoutesOverBench";
import { MATERIAL_CUES } from "./materialCues.constants";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialPlace } from "./getMaterialBoardFromInput";
import type { MaterialDestination } from "./getMaterialItemsFromInput";

/** The frames on which one part is handled, and where it goes. */
export type MaterialMove = {
  destination: MaterialDestination;
  massKg: number;
  grip: number;
  /** It is above everything that stands on the bench. */
  lift: number;
  /** It rests in the repair cradle. Only a part for repair does. */
  rest?: { from: number; to: number };
  land: number;
  release: number;
};

/** The frames of one slot, counted from its grip. */
type Slot = {
  frames: number;
  lift: number;
  rest: number;
  leave: number;
  landFromRest: number;
  land: number;
};

/** The hand lets go this long after a part has landed. */
const HOLD = 0.5;
/** All frames for the returned parts, with and without parts to follow. */
const PART_BUDGET = { beforeOutside: 54, alone: 72 };
const OUTSIDE_BUDGET = 24;
/** Slots at their shortest and at the length of a board with few parts. */
const PART_SLOT: { short: Slot; usual: Slot; longest: number } = {
  short: {
    frames: 9,
    lift: 1.25,
    rest: 3.5,
    leave: 5.5,
    landFromRest: 7,
    land: 7,
  },
  usual: {
    frames: 14,
    lift: 2,
    rest: 5,
    leave: 7,
    landFromRest: 10.5,
    land: 9.5,
  },
  longest: 18,
};
const OUTSIDE_SLOT: typeof PART_SLOT = {
  short: { ...PART_SLOT.short, frames: 8, land: 6 },
  usual: { ...PART_SLOT.usual, frames: 16, land: 13 },
  longest: 16,
};

/** Whole frames for each slot. The first ones take what does not divide. */
function _getSlotLengths({
  count,
  budget,
  longest,
}: Readonly<{ count: number; budget: number; longest: number }>): number[] {
  const total = Math.min(budget, count * longest);
  const shortest = Math.floor(total / count);
  return Array.from({ length: count }, (_, index) => {
    return shortest + (index < total - shortest * count ? 1 : 0);
  });
}

/** A slot between the two known ones, or as far beyond them. */
function _getSlot({
  frames,
  slots: { short, usual },
}: Readonly<{ frames: number; slots: typeof PART_SLOT }>): Slot {
  const t = (frames - short.frames) / (usual.frames - short.frames);
  const read = (name: keyof Slot): number => {
    return Motion.mix({ t, from: short[name], to: usual[name] });
  };
  return {
    frames,
    lift: read("lift"),
    rest: read("rest"),
    leave: read("leave"),
    landFromRest: read("landFromRest"),
    land: read("land"),
  };
}

/** The frames of every slot, the returned parts first. */
function _getSlots({ parts, replacementInputs }: Readonly<Input>): Slot[] {
  const numOutside = replacementInputs.length;
  return [
    ..._getSlotLengths({
      count: parts.length,
      budget: numOutside > 0 ? PART_BUDGET.beforeOutside : PART_BUDGET.alone,
      longest: PART_SLOT.longest,
    }).map((frames) => {
      return _getSlot({ frames, slots: PART_SLOT });
    }),
    ..._getSlotLengths({
      count: numOutside,
      budget: OUTSIDE_BUDGET,
      longest: OUTSIDE_SLOT.longest,
    }).map((frames) => {
      return _getSlot({ frames, slots: OUTSIDE_SLOT });
    }),
  ];
}

/**
 * How much faster a part is in the middle of its way than on average, for it
 * follows the theme's curve. The empty hand keeps one pace.
 */
const PEAK = 1.7;

/**
 * When a part lands in a bin if the way there and the way on to the next part
 * are to be equally fast. The bins stand at one end of the bench, and the
 * parts from outside at the other.
 */
function _getLandingInBin({
  lift,
  nextGrip,
  place: { source, target },
  nextPlace,
}: Readonly<{
  lift: number;
  nextGrip: number;
  place: MaterialPlace;
  nextPlace: MaterialPlace;
}>): number {
  const lifted = { x: source.x, y: BENCH.lane };
  const there = PEAK * getRouteLength(getCarriedRoute([lifted, target]));
  const onward = getRouteLength(getEmptyRoute([target, nextPlace.source]));
  const share = there / (there + onward);
  return lift + (nextGrip - HOLD - lift) * share;
}

/**
 * When each part is handled, one after another, the returned ones first. Read
 * by everything that moves or that answers a contact.
 */
export function getMaterialMovesFromInput(
  input: Readonly<Input>,
): MaterialMove[] {
  const slots = _getSlots(input);
  const board = getMaterialBoardFromInput(input);
  const places = getMaterialPlaces({ board, input });
  return getMaterialItemsFromInput(input).map((item, index) => {
    const { route, destination, massKg } = item;
    const slot = slots[index];
    const grip = slots.slice(0, index).reduce<number>((frame, { frames }) => {
      return frame + frames;
    }, MATERIAL_CUES.route);
    const lift = grip + slot.lift;
    const latest = grip + (route === "repair" ? slot.landFromRest : slot.land);
    const nextPlace = places[index + 1];
    const isInBin = destination !== "assembled";
    const land =
      isInBin && nextPlace
        ? Math.min(
            latest,
            _getLandingInBin({
              lift,
              nextGrip: grip + slot.frames,
              place: places[index],
              nextPlace,
            }),
          )
        : latest;
    return {
      destination,
      massKg,
      grip,
      lift,
      rest:
        route === "repair"
          ? { from: grip + slot.rest, to: grip + slot.leave }
          : undefined,
      land,
      release: land + HOLD,
    };
  });
}
