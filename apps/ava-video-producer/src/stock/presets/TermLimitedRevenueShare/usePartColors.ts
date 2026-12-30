import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The parts of a bar, from the left, by the names of their copy fields. */
export const PARTS = ["operating", "distribution", "retained"] as const;

/** The colors of what is spent, shared out and kept, from the left. */
export function usePartColors(accent: string): readonly string[] {
  const { accentAlt, highlight } = GraphicThemeHooks.useGraphicTokens().color;
  return [accentAlt, highlight, accent];
}
