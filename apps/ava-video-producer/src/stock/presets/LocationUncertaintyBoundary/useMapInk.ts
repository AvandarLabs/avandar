import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The color that stands out from the map, whatever color the map has. */
export function useMapInk(): string {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return useCardInk("surface") ?? color.text;
}
