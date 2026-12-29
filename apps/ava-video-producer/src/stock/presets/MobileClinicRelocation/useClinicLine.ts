import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/**
 * The theme's line for each part of the picture, and the widest it may get
 * before it runs into what stands next to it.
 */
const LINES = {
  /** Down the middle of the road. */
  lane: { role: "hairline", widest: 3 },
  pin: { role: "hairline", widest: 4 },
  body: { role: "default", widest: 6 },
  wheel: { role: "hairline", widest: 3 },
  /** The cross on the side of the clinic. */
  cross: { role: "heavy", widest: 7 },
  /** The smaller cross in front of the clinic's name. */
  headerCross: { role: "default", widest: 4 },
  headerRule: { role: "outline", widest: 3 },
  /** Between the slots and the people without one. */
  divider: { role: "hairline", widest: 3 },
  slot: { role: "hairline", widest: 2 },
  takenSlot: { role: "outline", widest: 2 },
  /** Around both tags of an emphasized pair. */
  ring: { role: "default", widest: 3 },
  /** From a total to what it is made of. */
  tree: { role: "hairline", widest: 2 },
  globe: { role: "hairline", widest: 5 },
} as const;

/** A part of the picture that is drawn in a line of its own. */
export type ClinicPart = keyof typeof LINES;

/**
 * How wide one part of `MobileClinicRelocation` is drawn: as the theme says,
 * as long as that leaves everything next to it clear.
 */
export function useClinicLine(part: ClinicPart): number {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { role, widest } = LINES[part];
  return Math.min(scales.stroke(stroke[role]), widest);
}
