import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The widest line that still leaves the small shapes of the map readable. */
const WIDEST = { fine: 2, figure: 3, gate: 5, closure: 7, road: 7 };

type UseConvoyStrokesResult = {
  house: number;
  figure: number;
  gate: number;
  closure: number;
  original: number;
  quietAlternate: number;
  alternate: number;
};

/**
 * The line widths of the map for `ConvoyRouteDetour`, as the theme sets them
 * and never so wide that a shape fills up or reaches the one next to it.
 */
export function useConvoyStrokes(): UseConvoyStrokesResult {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const getWidth = ({
    width,
    widest,
  }: Readonly<{ width: number; widest: number }>) => {
    return Math.min(scales.stroke(width), widest);
  };
  return {
    house: getWidth({ width: stroke.hairline, widest: WIDEST.fine }),
    figure: getWidth({ width: stroke.default, widest: WIDEST.figure }),
    gate: getWidth({ width: stroke.emphasis, widest: WIDEST.gate }),
    closure: getWidth({ width: stroke.heavy, widest: WIDEST.closure }),
    original: getWidth({ width: stroke.heavy, widest: WIDEST.road }),
    quietAlternate: getWidth({ width: stroke.emphasis, widest: WIDEST.road }),
    // The road that is taken is never thinner than the one that is closed.
    alternate: getWidth({
      width: Math.max(stroke.route, stroke.heavy),
      widest: WIDEST.road,
    }),
  };
}
