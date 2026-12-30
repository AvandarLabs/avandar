import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Edges } from "./draftLayoutHelpers";

/** The letters of a measured text, seen from the point it is painted from. */
export function getPaintedTextBox(fitted: Readonly<StockTextLayout>): Edges {
  const width = getPaintedWidthFromLayout(fitted);
  const left = fitted.slot.anchor === "middle" ? -width / 2 : 0;
  return {
    left,
    top: -getLetterReachFromLayout(fitted).above,
    right: left + width,
    bottom: getLastBaselineRise(fitted) + getLastLineDepthFromLayout(fitted),
  };
}
