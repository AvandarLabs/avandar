import { CARD, NUM_COLUMNS } from "./suppressionPlaces.constants";

/** The upper left corner of a card, and the middle of it. */
export type CardPlace = { x: number; y: number; middle: number };

/** Where the card of a cell stands. Both sides are laid out alike. */
export function getCardPlace({
  index,
  side,
}: Readonly<{ index: number; side: "local" | "public" }>): CardPlace {
  const first = side === "local" ? CARD.localX : CARD.publicX;
  const x = first + (index % NUM_COLUMNS) * CARD.columnStep;
  return {
    x,
    y: CARD.top + Math.floor(index / NUM_COLUMNS) * CARD.rowStep,
    middle: x + CARD.width / 2,
  };
}
