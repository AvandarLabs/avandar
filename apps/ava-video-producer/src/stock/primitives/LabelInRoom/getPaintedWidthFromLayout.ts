import { getLineAdvancesFromLayout } from "./getLineAdvancesFromLayout";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * How wide a measured label is painted with the theme's letter spacing, for
 * what is drawn around it or beside it. The width a Classic layout reports is
 * one its lines are broken at, without that spacing and with much to spare.
 *
 * A browser spaces every letter, the last one of a line too, and centers a
 * line with that space on its end. It is part of the width, so a centered
 * label stays within half of it on either side.
 */
export function getPaintedWidthFromLayout(
  layout: Readonly<StockTextLayout>,
): number {
  if (layout.profile !== "classic") {
    return layout.width;
  }
  const { letterSpacing = 0 } = layout.slot.role;
  // Letters that a theme moves closer are never counted as narrower.
  const spacing = Math.max(0, letterSpacing) * layout.slot.fontSize;
  return Math.max(
    0,
    ...getLineAdvancesFromLayout(layout).map(({ width, numLetters }) => {
      return width + numLetters * spacing;
    }),
  );
}
