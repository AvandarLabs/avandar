import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";

/** The endpoints of the drawn classroom's outline. */
export const CLASSROOM = {
  left: 90,
  right: 530,
  top: 200,
  bottom: 548,
} as const;

/** The endpoints of the drawn support room's outline. */
export const SUPPORT_ROOM = {
  left: 570,
  right: 930,
  top: 200,
  bottom: 548,
} as const;

type Room = Readonly<{
  left: number;
  right: number;
  top: number;
  bottom: number;
}>;

/** Returns the interior defined by a room's outline and stroke. */
export function useRoomTextContainer({
  left,
  right,
  top,
  bottom,
}: Room): TextFitContainer {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    left,
    top,
    width: right - left,
    height: bottom - top,
    radius: 0,
    stroke: scales.stroke(stroke.default) / 2,
  };
}
