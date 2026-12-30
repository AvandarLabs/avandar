import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";

/** One panel's box and its outline as it is drawn. */
type DrawnPanel = {
  x: number;
  y: number;
  width: number;
  height: number;
  strokeWidth: number;
};

/** The interior SourcePanel and DestinationLabels fit their labels to. */
export function useMergePanelFit({
  x,
  y,
  width,
  height,
  strokeWidth,
}: Readonly<DrawnPanel>): Pick<
  TextFitHint,
  "container" | "unsupportedGeometry"
> {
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
      stroke: strokeWidth / 2,
    },
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
}
