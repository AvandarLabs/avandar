import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The theme's line for each part of the picture, and the widest it may get
 * before it runs into what stands next to it.
 */
const LINES = {
  carrier: { role: "default", widest: 3 },
  wheel: { role: "hairline", widest: 3 },
  water: { role: "hairline", widest: 3 },
  road: { role: "hairline", widest: 3 },
  parcel: { role: "default", widest: 3 },
  /** The sign of its content, next to a parcel's number. */
  symbol: { role: "hairline", widest: 1.5 },
  /** The hoist and the cart. */
  equipment: { role: "default", widest: 3 },
  /** Under the place where the last carrier stops. */
  stopMark: { role: "default", widest: 3 },
} as const;

/** A part of the picture that is drawn in a line of its own. */
export type CargoPart = keyof typeof LINES;

/**
 * How wide one part of `AidCargoModeHandoff` is drawn: as the theme says, as
 * long as that leaves everything next to it clear.
 */
export function useCargoLine(part: CargoPart): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { role, widest } = LINES[part];
  return Math.min(scales.stroke(stroke[role]), widest);
}
