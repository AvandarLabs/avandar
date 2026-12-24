import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { BusSide } from "./EventBus.types";

type Options = Readonly<{
  panel: Readonly<{ x: number; y: number; width: number; height: number }>;
  side: BusSide;
  index: number;
}>;

/** Builds the fit hint for an endpoint label and its painted card. */
export function useEndpointCardFit({
  panel,
  side,
  index,
}: Options): TextFitHint {
  const style = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return {
    slotId: `${side}.${index}`,
    fieldPath: [side, index],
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
