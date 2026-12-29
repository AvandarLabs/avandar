import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STATUS_PANEL } from "./StatusCycle.constants";
import type { TextFitHint } from "../../textFit/textFit.types";

/** Supplies the shared panel's interior bounds to the status labels. */
export function useStatusPanelFit(): Pick<
  TextFitHint,
  "container" | "unsupportedGeometry"
> {
  const style = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return {
    container: {
      left: STATUS_PANEL.x,
      top: STATUS_PANEL.y,
      width: STATUS_PANEL.width,
      height: STATUS_PANEL.height,
      radius: shapes.corner(style.radius),
      stroke: shapes.stroke(style.strokeWidth) / 2,
    },
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
}
