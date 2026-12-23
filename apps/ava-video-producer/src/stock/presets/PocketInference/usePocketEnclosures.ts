import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./PocketInference.schema";

const PHONE_CORNER = 38;
const SCREEN_INSET_CORNER = 16;

/** Returns the drawn device casing at its authored size and themed stroke. */
export function usePocketDeviceContainer(
  shape: Input["deviceShape"],
): TextFitContainer {
  const { corner, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const phone = shape === "phone";
  return {
    left: phone ? 174 : 142,
    top: 90,
    width: phone ? 612 : 676,
    height: 414,
    radius: scales.corner(phone ? PHONE_CORNER : corner.panel),
    stroke: scales.stroke(stroke.default) / 2,
  };
}

/** Returns the socket's drawn rectangle and resolved corner. */
export function usePocketSocketContainer(
  showCutaway: boolean,
): TextFitContainer {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    left: 194,
    top: 122,
    width: 572,
    height: 88,
    radius: scales.corner(showCutaway ? corner.chip : SCREEN_INSET_CORNER),
    stroke: 0.5,
  };
}
