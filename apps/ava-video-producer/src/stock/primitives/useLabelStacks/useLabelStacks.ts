import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLabelStackRooms } from "./getLabelStackRooms/getLabelStackRooms";
import type {
  LabelStack,
  LabelStackRoom,
} from "./getLabelStackRooms/getLabelStackRooms";

/**
 * The rooms of stacked labels in the theme's data type. Use it where a name, a
 * figure and a unit belong together and any of them may need more lines.
 */
export function useLabelStacks(
  stacks: readonly LabelStack[],
): LabelStackRoom[][] {
  return getLabelStackRooms({
    role: GraphicThemeHooks.useGraphicTokens().text.graphic.data,
    themeSize: GraphicThemeHooks.useGraphicFontSize("xs"),
    stacks,
  });
}
