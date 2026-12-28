import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The heaviest line that keeps clear of the words beside it. */
const HEAVIEST = 3;

type BoxStyle = { rx: number; strokeWidth: number };
type PushdownStyle = {
  border: { strokeWidth: number; strokeDasharray: string };
  badge: BoxStyle;
  row: BoxStyle;
  verdict: { strokeWidth: number };
};

/** The look of the border, the condition and the rows in the theme. */
export function usePushdownStyle(): PushdownStyle {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "PredicatePushdownBoundary",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const getStroke = (width: number): number => {
    return Math.min(scales.stroke(width), HEAVIEST);
  };
  return {
    border: {
      strokeWidth: getStroke(style.boundaryWidth),
      strokeDasharray: style.boundaryDash.join(" "),
    },
    badge: {
      rx: scales.corner(style.predicateRadius),
      strokeWidth: getStroke(style.predicateStrokeWidth),
    },
    row: {
      rx: scales.corner(style.rowRadius),
      strokeWidth: getStroke(style.rowStrokeWidth),
    },
    verdict: { strokeWidth: getStroke(style.gateWidth) },
  };
}
