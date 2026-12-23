import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The theme's line for each part of the dialogue, and the widest it may get
 * before it runs into what stands next to it.
 */
const LINES = {
  /** Around the speaker's own words, 14 units from the card under it. */
  original: { role: "default", widest: 6 },
  /** Around an interpretation, always finer than around its source. */
  interpreted: { role: "hairline", widest: 5 },
  /** On both sides of a row's heading, always fine. */
  rule: { role: "hairline", widest: 5 },
  /** From an original to its interpretation. */
  link: { role: "default", widest: 6 },
  /** The arms of whoever is talking. */
  arms: { role: "emphasis", widest: 9 },
  /** The table and its legs. */
  table: { role: "heavy", widest: 12 },
  /** Between the two heads, over the interpreter's. */
  sightline: { role: "guide", widest: 5 },
} as const;

/**
 * How wide one part of the dialogue is drawn: as the theme says, as long as
 * that leaves everything next to it clear.
 */
export function useDialogueLine(part: keyof typeof LINES): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { role, widest } = LINES[part];
  return Math.min(scales.stroke(stroke[role]), widest);
}
