import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** Painted widths of the routes under the theme that is drawn. */
export type RouteWidths = {
  /** The charge and the delivery. */
  pipe: number;
  /** Both loss channels. */
  loss: number;
};

/** Widths at the theme's own scale. */
const PIPE_WIDTH = 8;
const LOSS_WIDTH = 5;

/** Reads how wide the theme draws the routes. */
export function useRouteWidths(): RouteWidths {
  const { stroke } = GraphicThemeHooks.useGraphicShapeScales();
  return { pipe: stroke(PIPE_WIDTH), loss: stroke(LOSS_WIDTH) };
}
