import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/**
 * How wide a measured text is painted. The width a layout reports for Arial
 * is one its lines are broken at, with much to spare. This one stays close to
 * the letters, for a bubble drawn around them or a name kept off a wall.
 */
export function getTextWidthFromLayout(
  fitted: Readonly<StockTextLayout>,
): number {
  const { fontSize, role } = fitted.slot;
  if (role.fontId !== "arial") {
    return fitted.width;
  }
  return Math.max(
    0,
    ...getTextLinesFromLayout(fitted).map((text) => {
      return getConservativeWidthFromText({ text, fontSize });
    }),
  );
}
