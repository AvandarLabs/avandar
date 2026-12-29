import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The color that ties a section, its values on their way and its row. */
export function useSectionColor({
  blockIndex,
  accent,
}: Readonly<{ blockIndex: number; accent: string }>): string {
  const { accentAlt, highlight } = GraphicThemeHooks.useGraphicTokens().color;
  return [accent, accentAlt, highlight][blockIndex];
}
