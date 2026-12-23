import { useMemo } from "react";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The heaviest each line may get before it meets what is drawn next to it,
 * such as the exit arrow over the passing sediment.
 */
const HEAVIEST = {
  hill: 6,
  /** The far edge of the hill's surface. */
  surface: 3,
  /** The dashed line at the exit. */
  exit: 3,
  tray: 6,
  treatment: 4.5,
  sediment: 2.5,
  arrow: 6,
  /** The steward's head, and the rest of them. */
  head: 6,
  body: 9,
} as const;

/** The least outline that keeps a sliver of sediment in sight. */
const LIGHTEST_SEDIMENT = 1.2;

/** The width of every line in the picture. */
export type SedimentStrokes = Readonly<Record<keyof typeof HEAVIEST, number>>;

/**
 * Line widths under the current theme, each as heavy as the theme asks and
 * its place allows. Every line of `ContourSedimentRetention` is drawn with
 * them, and `useSedimentScene` keeps the sediment clear of them.
 */
export function useSedimentStrokes(): SedimentStrokes {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return useMemo(() => {
    const hairline = scales.stroke(stroke.hairline);
    const outline = scales.stroke(stroke.outline);
    const line = scales.stroke(stroke.default);
    return {
      hill: Math.min(line, HEAVIEST.hill),
      surface: Math.min(hairline, HEAVIEST.surface),
      exit: Math.min(hairline, HEAVIEST.exit),
      tray: Math.min(line, HEAVIEST.tray),
      treatment: Math.min(outline, HEAVIEST.treatment),
      sediment: Math.max(
        LIGHTEST_SEDIMENT,
        Math.min(outline, HEAVIEST.sediment),
      ),
      arrow: Math.min(line, HEAVIEST.arrow),
      head: Math.min(line, HEAVIEST.head),
      body: Math.min(scales.stroke(stroke.emphasis), HEAVIEST.body),
    };
  }, [stroke, scales]);
}
