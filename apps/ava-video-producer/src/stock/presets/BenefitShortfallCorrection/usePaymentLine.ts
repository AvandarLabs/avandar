import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The theme's line for each part of a payment, and the widest it may get
 * before it runs into what stands next to it.
 */
const LINES = {
  /** Around the wells. */
  tray: { role: "hairline", widest: 5 },
  /** Around the envelope and down its flap. */
  envelope: { role: "outline", widest: 5 },
  /** Over the wells that miss a unit. */
  brace: { role: "default", widest: 6 },
  /** The hand and its arm, between a unit and the wells beside it. */
  hand: { role: "emphasis", widest: 6 },
} as const;

/**
 * How wide one part of a payment is drawn: as the theme says, as long as that
 * leaves everything next to it clear.
 */
export function usePaymentLine(part: keyof typeof LINES): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { role, widest } = LINES[part];
  return Math.min(scales.stroke(stroke[role]), widest);
}
