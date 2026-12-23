import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";

/**
 * The line height every column of the transfer keeps room for, on as many
 * lines as it allows. It is also the one a theme gets when it names none.
 */
const MAX_LINE_HEIGHT = 1.3;

/**
 * The type style of the transfer's names, IDs and captions. A theme may set
 * their lines closer together, but not so far apart that a long text runs out
 * of its column, into its neighbor or past the folio's opening.
 */
export function useTransferTextRole(): ResolvedTypeStyle {
  const role = GraphicThemeHooks.useGraphicTheme().semantic.text.graphic.data;
  const { lineHeight = MAX_LINE_HEIGHT } = role;
  return { ...role, lineHeight: Math.min(lineHeight, MAX_LINE_HEIGHT) };
}
