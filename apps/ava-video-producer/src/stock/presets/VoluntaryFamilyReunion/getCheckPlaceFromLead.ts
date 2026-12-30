import { REUNION_PLACES } from "./reunionPlaces.constants";

type CheckPlace = {
  /** The box under the card that the check goes into. */
  box: { x: number; y: number; width: number; height: number };
  /** Where the stroke of the check starts. */
  check: { x: number; y: number };
  /** Where the lead's hand touches it. */
  contact: { x: number; y: number };
};

/** From the start of the check's stroke to its lowest point. */
const CHECK_CORNER = 6;

/**
 * The check, its box and the point the lead touches. The box hangs beside the
 * lead's head, so that the hand has a short way to it.
 */
export function getCheckPlaceFromLead(leadX: number): CheckPlace {
  const { card, checkBox } = REUNION_PLACES;
  const box = {
    x: leadX + checkBox.fromLead,
    y: card.top + card.height,
    width: checkBox.width,
    height: checkBox.height,
  };
  const check = { x: box.x + 9, y: box.y + 23 };
  return { box, check, contact: { x: check.x + CHECK_CORNER, y: check.y } };
}
