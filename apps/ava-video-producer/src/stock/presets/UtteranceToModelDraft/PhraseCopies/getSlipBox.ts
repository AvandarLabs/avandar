import { getPaintedTextBox } from "../getPaintedTextBox";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Edges } from "../draftLayoutHelpers";

/** What stays free around the words. */
const PADDING = 4;

/** The slip around the words of a phrase, from the point of its text. */
export function getSlipBox(fitted: Readonly<StockTextLayout>): Edges {
  const { left, top, right, bottom } = getPaintedTextBox(fitted);
  return {
    left: left - PADDING,
    top: top - PADDING,
    right: right + PADDING,
    bottom: bottom + PADDING,
  };
}
