import { Motion } from "../../../motion";
import { getMaterialItemsFromInput } from "./getMaterialItemsFromInput";
import { MATERIAL_CUES } from "./materialCues.constants";
import type { Input } from "./ComponentMaterialReturn.schema";

/** The places a part may end in. */
export type MaterialDestination = "assembled" | "recycle" | "residue";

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
    landFromRest: 11,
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

/** Where each route ends. */
const DESTINATIONS = {
  reuse: "assembled",
  repair: "assembled",
  replacement: "assembled",
  recycle: "recycle",
  residue: "residue",
} as const;

/**
 * When each part is handled, one after another, the returned ones first. Read
 * by everything that moves or that answers a contact.
 */
export function getMaterialMovesFromInput(
  input: Readonly<Input>,
): MaterialMove[] {
  const numOutside = input.replacementInputs.length;
  const slots = [
    ..._getSlotLengths({
      count: input.parts.length,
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
  return getMaterialItemsFromInput(input).map(({ route, massKg }, index) => {
    const slot = slots[index];
    const grip = slots.slice(0, index).reduce<number>((frame, { frames }) => {
      return frame + frames;
    }, MATERIAL_CUES.route);
    const land = grip + (route === "repair" ? slot.landFromRest : slot.land);
    return {
      destination: DESTINATIONS[route],
      massKg,
      grip,
      lift: grip + slot.lift,
      rest:
        route === "repair"
          ? { from: grip + slot.rest, to: grip + slot.leave }
          : undefined,
      land,
      release: land + HOLD,
    };
  });
}
