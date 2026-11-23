import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCoordinateFrameRegistrationTextSlots } from "./getCoordinateFrameRegistrationTextSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./CoordinateFrameRegistration.schema";

/** Shares pure registration text geometry with each drawing consumer. */
export function useRegistrationTextSlots(input: Input): readonly TextSlot[] {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return getCoordinateFrameRegistrationTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
}
