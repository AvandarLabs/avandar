import type { TextBounds } from "./textMetrics.types";

type GetBoundsFromEdgesOptions = {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  round?: boolean;
};

/** Creates a pixel rectangle, optionally rounding outward at the final edge. */
export function getBoundsFromEdges({
  xMin,
  yMin,
  xMax,
  yMax,
  round = false,
}: Readonly<GetBoundsFromEdgesOptions>): TextBounds {
  const left = round ? Math.floor(xMin * 64) / 64 : xMin;
  const top = round ? Math.floor(yMin * 64) / 64 : yMin;
  const right = round ? Math.ceil(xMax * 64) / 64 : xMax;
  const bottom = round ? Math.ceil(yMax * 64) / 64 : yMax;
  return {
    xMin: left,
    yMin: top,
    xMax: right,
    yMax: bottom,
    width: right - left,
    height: bottom - top,
  };
}
