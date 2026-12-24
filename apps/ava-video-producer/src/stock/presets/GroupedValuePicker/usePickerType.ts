import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerTypeFromRooms } from "./getPickerLabelLayout";
import type { PickerRoom, PickerType } from "./getPickerLabelLayout";

/** The sizes this graphic is laid out for, by step of the type scale. */
const USUAL_SIZES = { "3xs": 12, xs: 14, md: 16, xl: 18, "2xl": 20 } as const;

/** The size the theme gives a step of its type scale, as far as rooms allow. */
export function usePickerType({
  step,
  rooms,
}: Readonly<{
  step: keyof typeof USUAL_SIZES;
  rooms: readonly PickerRoom[];
}>): PickerType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize(step);
  return getPickerTypeFromRooms({
    role,
    themeSize,
    usualSize: USUAL_SIZES[step],
    rooms,
  });
}
