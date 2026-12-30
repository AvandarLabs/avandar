/** Where the criterion, the slot and both cards stand, in canvas units. */

type Seat = {
  /** The middle of the card. */
  x: number;
  /** From its left edge to its right one. */
  width: number;
};

type Area = {
  /** The left edge. */
  x: number;
  /** The top edge. */
  y: number;
  /** From its left edge to its right one. */
  width: number;
  /** From its top edge to its bottom one. */
  height: number;
};

/** The place both options take in turn, under the criterion. */
export const SELECTION_SLOT: Area = { x: 352, y: 202, width: 336, height: 320 };
/** The middle of the slot, the criterion and the link between them. */
export const SLOT_CENTER: number = SELECTION_SLOT.x + SELECTION_SLOT.width / 2;
/** A card's height and place, the same in the slot and beside it. */
export const CARD: Pick<Area, "y" | "height"> = { y: 210, height: 304 };
/** An option in the slot. */
export const SEATED_CARD: Seat = { x: SLOT_CENTER, width: 320 };
/** The original once it is set aside, in the bay left of the slot. */
export const SET_ASIDE_CARD: Seat = { x: 182, width: 296 };
/** The replacement's first place, whole on the canvas right of the slot. */
export const ENTERING_CARD: Seat = { x: SLOT_CENTER + 240, width: 320 };
/** The first baseline of the criterion and the end of its room. */
export const CRITERION = {
  /** The first baseline. */
  y: 88,
  /** The width its lines are set in. */
  width: 816,
  /** The lowest its last line may reach. */
  bottom: 160,
};
/** The middle of the marker on a card, between its status and its name. */
export const MARKER_Y = 286;
/** The widest line of a marker that stays clear of both of them. */
export const MAX_MARKER_STROKE = 5;
