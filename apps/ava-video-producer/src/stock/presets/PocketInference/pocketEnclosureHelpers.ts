import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./PocketInference.schema";

const PHONE_CORNER = 38;
const SCREEN_INSET_CORNER = 16;
/** The widest casing that leaves the pulse its way beside a phone's socket. */
const MAX_CASING_WIDTH = 12;

/** Returns the device casing as it is drawn, at its authored size. */
export function usePocketCasing(shape: Input["deviceShape"]): TextFitContainer {
  const { corner, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const phone = shape === "phone";
  return {
    left: phone ? 174 : 142,
    top: 90,
    width: phone ? 612 : 676,
    height: 414,
    radius: scales.corner(phone ? PHONE_CORNER : corner.panel),
    stroke: Math.min(scales.stroke(stroke.default), MAX_CASING_WIDTH) / 2,
  };
}

/**
 * What words in the device are checked against: the casing at the theme's own
 * line width. The drawn one may be thinner, but a theme whose lines would run
 * into the words is still refused rather than quietly changed.
 */
export function usePocketDeviceContainer(
  shape: Input["deviceShape"],
): TextFitContainer {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    ...usePocketCasing(shape),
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
