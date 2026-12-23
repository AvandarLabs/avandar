import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The theme's line for each part of the picture, and the widest it may get
 * before it runs into what stands next to it.
 */
const LINES = {
  /** Around a row. */
  band: { role: "hairline", widest: 1.5 },
  /** What a container rides on, close above its facts. */
  rail: { role: "hairline", widest: 1.75 },
  /** Around one fact, in the row and in the legend. */
  mark: { role: "hairline", widest: 1.75 },
  /** Around facts that are still open, between them and the rail. */
  exception: { role: "outline", widest: 1.5 },
  /** From the last stop to the legend. */
  bracket: { role: "outline", widest: 3 },
  globe: { role: "hairline", widest: 6 },
  /** Containers and stops, on a grid of 48 units each. */
  glyph: { role: "default", widest: 6 },
} as const;

/**
 * How wide one part of the custody picture is drawn: as the theme says, as
 * long as that leaves everything next to it clear.
 */
export function useCustodyLine(part: keyof typeof LINES): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { role, widest } = LINES[part];
  return Math.min(scales.stroke(stroke[role]), widest);
}
