import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getFootprintDashFromIndex } from "./getFootprintDashFromIndex";

/** The line of one area, in the key, on the map and where it answers. */
export type AreaStyle = { stroke: string; strokeDasharray: string | undefined };

/**
 * The color and the dashes of each area. The accent stands for what they
 * cover together, so only a fourth area takes it too.
 */
export function useAreaStyles(accent: string): AreaStyle[] {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return [color.accentAlt, color.positive, color.highlight, accent].map(
    (stroke, index) => {
      const strokeDasharray = getFootprintDashFromIndex({ atomic, index });
      return { stroke, strokeDasharray };
    },
  );
}
