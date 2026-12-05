import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";

type EndpointCard = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Measures an endpoint label against its painted card and frozen width. */
export function useEndpointCardFit(
  panel: Readonly<EndpointCard>,
  field: "producers" | "subscribers",
  index: number,
): TextFitHint {
  const style = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return {
    slotId: `${field}.${index}`,
    fieldPath: [field, index],
    container: {
      left: panel.x,
      top: panel.y,
      width: panel.width,
      height: panel.height,
      radius: shapes.corner(style.radius),
      stroke: shapes.stroke(style.strokeWidth) / 2,
    },
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
    classicReference: { fontId: "arial", fontSize: 21, width: 100 },
  };
}
