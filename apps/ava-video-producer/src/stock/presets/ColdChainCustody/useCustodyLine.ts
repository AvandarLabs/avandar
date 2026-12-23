import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The theme's line for each part of the picture, and the widest it may get
 * before it runs into what stands next to it.
 */
const LINES = {
  /** Around a row. */
  band: { role: "hairline", widest: 1.25 },
  /** What a container rides on, close above its facts. */
  rail: { role: "hairline", widest: 1.25 },
  /** Around one fact, in the row and in the legend. */
  mark: { role: "hairline", widest: 1.5 },
  /** Around facts that are still open, between them and the rail. */
  exception: { role: "outline", widest: 1.5 },
  /** From the last stop to the legend. */
  bracket: { role: "outline", widest: 3 },
  globe: { role: "hairline", widest: 6 },
  /** Stops, on a grid of 48 units each. */
  stop: { role: "default", widest: 6 },
  /** Containers, on the same grid, close above the outlines. */
  container: { role: "default", widest: 4 },
} as const;

/** A part of the picture that is drawn in a line of its own. */
export type CustodyPart = keyof typeof LINES;

/**
 * How wide one part of the custody picture is drawn: as the theme says, as
 * long as that leaves everything next to it clear.
 */
export function useCustodyLine(part: CustodyPart): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { role, widest } = LINES[part];
  return Math.min(scales.stroke(stroke[role]), widest);
}
