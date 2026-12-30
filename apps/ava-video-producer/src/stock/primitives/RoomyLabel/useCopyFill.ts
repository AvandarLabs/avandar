import { toRgba } from "@mantine/core";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getColorOver } from "../getColorOver/getColorOver";

/**
 * The fill of a copy that moves over other cards and their edges. None of them
 * may show through it, whatever the theme makes of its cards.
 */
export function useCopyFill(): string {
  const { elevated, surface, ground } =
    GraphicThemeHooks.useGraphicTokens().color;
  return toRgba(elevated).a === 1
    ? elevated
    : getColorOver({
        color: elevated,
        behind: getColorOver({ color: surface, behind: ground }),
      });
}
