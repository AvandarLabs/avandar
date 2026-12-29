import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COLUMN, VALUE_INSET } from "./evidenceLayout.constants";

/** The size of all values, and where they stand in their cells. */
export type ValueType = {
  fontSize: number;
  /** From the top of a cell to the baseline of its value. */
  baseline: number;
};

/** The largest letters a cell has room for. */
const MOST_SIZE = 24;
/** The letters that the cells are laid out for, and their baseline. */
const USUAL = { letters: 12, baseline: 26 };
/** The middle of a capital over its baseline, in parts of its size. */
const MIDDLE = 0.36;

/** The width a cell has for its value. */
export const VALUE_ROOM = COLUMN.width - 1.5 * VALUE_INSET;

/**
 * One size for every value of the column, so that no value looks like it
 * counts for more. It is the theme's data size, as far as the longest value
 * fits its cell.
 */
export function useValueType(values: readonly string[]): ValueType {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const longest = Math.max(
    ...values.map((value) => {
      return value.length;
    }),
  );
  // No letter is wider than the type size.
  const fontSize = Math.min(data.fontSize, MOST_SIZE, VALUE_ROOM / longest);
  return {
    fontSize,
    baseline: USUAL.baseline + MIDDLE * (fontSize - USUAL.letters),
  };
}
