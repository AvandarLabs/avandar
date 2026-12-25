import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** How an outline is drawn, on the map and in the key. */
type SheetStyle = {
  stroke: string;
  strokeWidth: number;
  strokeDasharray: string | undefined;
};

/**
 * The line of the first or the second layer. They differ in color and in
 * their dashes, so that they can be told apart without color.
 */
export function useSheetStyle(index: number): SheetStyle {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  return index === 0
    ? { stroke: color.accentAlt, strokeWidth, strokeDasharray: undefined }
    : {
        stroke: color.positive,
        strokeWidth,
        strokeDasharray: atomic.dash.bold.join(" "),
      };
}
