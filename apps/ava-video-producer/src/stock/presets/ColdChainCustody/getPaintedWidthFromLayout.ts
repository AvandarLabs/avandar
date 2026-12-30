import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * How wide the widest line of a measured label is painted, with the letter
 * spacing of its type style. Read it wherever a label has to stay in its
 * place: the width that a layout reports for Arial or Courier has much to
 * spare, and leaves out letter spacing.
 */
export function getPaintedWidthFromLayout(
  fitted: Readonly<StockTextLayout>,
): number {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     A layout in Arial or Courier reports no width that is ever painted. */
  if (fitted.profile !== "classic") {
    return fitted.width;
  }
  const { fontSize, role } = fitted.slot;
  // Letters that stand closer only make a line shorter than this.
  const spacing = Math.max(0, role.letterSpacing ?? 0) * fontSize;
  const mono = role.fontId === "courier";
  return Math.max(
    0,
    ...getTextLinesFromLayout(fitted).map((text) => {
      const width = getConservativeWidthFromText({ text, fontSize, mono });
      return width + spacing * text.length;
    }),
  );
}
