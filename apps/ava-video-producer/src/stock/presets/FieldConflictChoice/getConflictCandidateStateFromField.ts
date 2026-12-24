import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import type { Input } from "./FieldConflictChoice.schema";

/** What both cards of one row are placed from. */
export type ConflictLane = {
  field: Input["fields"][number];
  input: Input;
  /** The top of the row. */
  y: number;
  /** How visible the decision is, from 0 to 1. */
  decided: number;
  /** How far the cards have come after it, from 0 to 1. */
  moved: number;
};

/** One source's card in a row. */
export type ConflictCandidateState = {
  value: string;
  isChosen: boolean;
  /** Whether it has left because the input keeps no alternatives. */
  isHidden: boolean;
  x: number;
  top: number;
  /** How visible all of it is. Only a value that leaves loses any of it. */
  opacity: number;
  /** How far its card has stepped back behind the result, from 0 to 1. */
  passedOver: number;
};

/** A card's size. Two of them stand in a row with a gutter between. */
export const CARD: {
  /** What each of two cards leaves of the canvas beside the gutter. */
  width: number;
  /** Room for three lines of 12 and 14 units. */
  height: number;
} = { width: 416, height: 66 };
/** The left edges of the two places. A rail brings the result to the first. */
const PLACES = [44, 500] as const;

/**
 * Where one source's card stands and how visible it is. Only an explicit
 * choice moves a card or lets one leave, and only a rail moves any.
 */
export function getConflictCandidateStateFromField({
  source,
  sourceIndex,
  field,
  input,
  y,
  moved,
}: Readonly<
  Omit<ConflictLane, "decided"> & {
    source: Input["sources"][number];
    sourceIndex: number;
  }
>): ConflictCandidateState {
  const candidate = field.candidates.find(propEq("sourceId", source.id));
  if (!candidate) {
    throw new Error("A validated field must contain every source.");
  }
  const isChosen = field.chosenSourceId === source.id;
  const isLoser = field.chosenSourceId !== null && !isChosen;
  const isSliding =
    input.decisionStyle === "sliding-rail" && (isChosen || isLoser);
  const start = PLACES[sourceIndex];
  const isLeaving = isLoser && !input.showRetainedAlternatives;
  return {
    value: candidate.value,
    isChosen,
    isHidden: isLeaving && moved === 1,
    x: isSliding
      ? Motion.mix({ t: moved, from: start, to: PLACES[isChosen ? 0 : 1] })
      : start,
    top: y + 30,
    opacity: isLeaving ? 1 - moved : 1,
    passedOver: isLoser ? moved : 0,
  };
}

/** The chosen card's corner, or undefined in a row without a choice. */
export function getChosenPlaceFromLane(
  lane: Readonly<ConflictLane>,
): { x: number; top: number } | undefined {
  const { field, input } = lane;
  const sourceIndex = input.sources.findIndex(({ id }) => {
    return id === field.chosenSourceId;
  });
  if (sourceIndex < 0) {
    return undefined;
  }
  const { x, top } = getConflictCandidateStateFromField({
    ...lane,
    source: input.sources[sourceIndex],
    sourceIndex,
  });
  return { x, top };
}
