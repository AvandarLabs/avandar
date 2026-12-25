import { PLACE_MIDDLES } from "../rehearsalLayout.constants";
import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../SchoolTransitionRehearsal.schema";

/** The card of a step. */
export const STEP_CARD = {
  /** The upper edge of both cards. */
  top: 508,
  /** The width of each card. */
  width: 236,
  /** The height of each card. */
  height: 80,
  /** How far the middle of the ring stands from the card's upper left edges. */
  mark: 24,
};
/** Where the words start, and how far they stay off the card's edges. */
const WORDS_X = 46;
const PADDING = 9;

/** The room for a step's words, and the left edge of its card. */
export type StepRoom = LabelRoom & { x: number; cardX: number };

/** A room for each step, on a card in the middle under the step's place. */
export function getStepRooms(stops: Input["stops"]): StepRoom[] {
  return stops.map(({ actionLabel }, index) => {
    const cardX = PLACE_MIDDLES[index] - STEP_CARD.width / 2;
    return {
      cardX,
      text: actionLabel,
      x: cardX + WORDS_X,
      y: STEP_CARD.top + 29,
      width: STEP_CARD.width - WORDS_X - PADDING,
      maxLines: 4,
      bottom: STEP_CARD.top + STEP_CARD.height - PADDING / 2,
    };
  });
}
