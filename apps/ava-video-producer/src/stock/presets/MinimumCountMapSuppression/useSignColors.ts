import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../primitives/getColorOver/getColorOver";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The colors of the signs on the stage. */
export type SignColors = {
  /** A count that is held back. */
  heldBack: string;
  /** A zero, and a cell without data. */
  quiet: string;
};

/** The theme's colors for signs, none of them stronger than a count. */
export function useSignColors(): SignColors {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const ink = text.graphic.data.color;
  const getContrast = (foreground: string): number => {
    return TextContrast.getContrastRatioFromColors({
      foreground: getColorOver({ color: foreground, behind: color.ground }),
      background: color.ground,
    });
  };
  const getAtMostInk = (own: string): string => {
    return getContrast(own) > getContrast(ink) ? ink : own;
  };
  return {
    heldBack: getAtMostInk(color.highlight),
    quiet: getAtMostInk(color.textMuted),
  };
}
