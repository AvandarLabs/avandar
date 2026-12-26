import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { getColorOver } from "../../../primitives/getColorOver/getColorOver";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** An opaque fill and the color of words on it. */
export type GridFill = { fill: string; ink: string };

/** The colors and lines of plot and boxes. */
export type GridPaint = {
  /** A point and its number. Tokens pass over each other. */
  token: GridFill;
  /** A box that holds this share of all points. */
  getShade: (share: number) => GridFill;
  lineWidth: number;
};

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;

/** Opaque colors, and words that can be read on them. */
export function useGridPaint(accent: string): GridPaint {
  const { atomic, mantine } = GraphicThemeHooks.useGraphicTheme();
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  const lineWidth = useCappedStroke("hairline");
  const usual = text.graphic.data.color;
  const getFill = (opacity: number): GridFill => {
    const fill = getColorOver({ color: accent, opacity, behind: color.ground });
    const getContrast = (foreground: string): number => {
      return TextContrast.getContrastRatioFromColors({
        foreground: getColorOver({ color: foreground, behind: fill }),
        background: fill,
      });
    };
    const inks = [usual, color.ground, mantine.black, mantine.white];
    const strongest = inks.reduce((best, ink) => {
      return getContrast(ink) > getContrast(best) ? ink : best;
    });
    return { fill, ink: getContrast(usual) >= READABLE ? usual : strongest };
  };
  return {
    lineWidth,
    token: getFill(atomic.opacity["55"]),
    getShade: (share) => {
      return getFill(wash(share * atomic.opacity["35"]));
    },
  };
}
