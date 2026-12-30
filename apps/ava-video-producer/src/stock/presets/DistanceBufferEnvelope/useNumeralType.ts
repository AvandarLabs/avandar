import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** No digit of a data font is wider than this part of its size. */
const WIDEST_DIGIT = 0.65;
/** The size the rows of the table are laid out for. */
const USUAL_SIZE = 12;

/** The size of a number, and how much lower it stands for it. */
export type NumeralType = {
  fontSize: number;
  /** Larger digits start lower, so their tops stay in place. */
  drop: number;
};

/** The theme's type for numbers, as far as the longest one has room. */
export function useNumeralType({
  width,
  length,
}: Readonly<{
  width: number;
  /** The number of characters of the longest one. */
  length: number;
}>): NumeralType {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const fontSize = Math.min(data.fontSize, width / length / WIDEST_DIGIT);
  return { fontSize, drop: Math.max(0, fontSize - USUAL_SIZE) };
}
