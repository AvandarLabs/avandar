import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** Painted widths the geometry depends on, under the theme that is drawn. */
export type SceneWidths = {
  /** The charge and the delivery. */
  pipe: number;
  /** Both loss channels. */
  loss: number;
  /** From the casing's edge to the outside of its outline. */
  wall: number;
  /** The same, as far as a hand-drawn outline may stray. */
  widestWall: number;
};

/** Widths at the theme's own scale. */
const PIPE_WIDTH = 8;
const LOSS_WIDTH = 5;
/** The furthest a steady hand-drawn outline strays from its edge. */
const STRAY = 1.5;

/** Reads how wide the theme draws the routes and the casing's outline. */
export function useSceneWidths(): SceneWidths {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const wall = scales.stroke(stroke.default) / 2;
  return {
    pipe: scales.stroke(PIPE_WIDTH),
    loss: scales.stroke(LOSS_WIDTH),
    wall,
    widestWall: sketch.box.roughness === 0 ? wall : wall + STRAY,
  };
}
