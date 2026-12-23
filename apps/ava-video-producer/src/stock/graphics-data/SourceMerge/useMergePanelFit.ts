import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";

/** Checks label panel interiors for SourceRow and Destination. */
export function useMergePanelFit({
  x,
  y,
  width,
  height,
}: Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>): Pick<TextFitHint, "container" | "unsupportedGeometry"> {
  const style = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return {
    container: {
      left: x,
      top: y,
      width,
      height,
      radius: shapes.corner(style.radius),
      stroke: shapes.stroke(style.strokeWidth) / 2,
    },
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
}
