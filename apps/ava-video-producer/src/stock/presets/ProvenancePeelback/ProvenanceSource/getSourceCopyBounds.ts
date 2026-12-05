import { getTranslatedCopyBounds } from "../getTranslatedCopyBounds";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";

type Options = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  angle: number;
};

/** Bounds upright copy inside the rotating sheet and the stock canvas. */
export function getSourceCopyBounds(
  options: Readonly<Options>,
): StockTextRectangle {
  const { width, height, radius, angle } = options;
  const sine = Math.abs(Math.sin((angle * Math.PI) / 180));
  // Each inset covers the maximum inward sweep of the perpendicular edge.
  const x = radius + 0.5 + (height / 2) * sine;
  const y = radius + 0.5 + (width / 2) * sine;
  return getTranslatedCopyBounds(
    { x, y, width: width - 2 * x, height: height - 2 * y },
    options,
  );
}
