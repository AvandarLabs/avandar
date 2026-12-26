import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The whole base once it is in place. Its words are fitted into it. */
export const SLAB: Readonly<StockTextRectangle> = {
  x: 80,
  y: 390,
  width: 800,
  height: 160,
};

/** A card before it lifts, whatever its place in the pair. */
export const CARD: Readonly<Omit<StockTextRectangle, "x">> = {
  y: 180,
  width: 360,
  height: 190,
};

/** How far both cards rise to make room for the base. */
export const CARD_LIFT = 40;

/** The left edge of a card, by its place in the pair. */
export function getCardX(index: number): number {
  return SLAB.x + index * (SLAB.width - CARD.width);
}
