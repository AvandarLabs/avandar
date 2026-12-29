import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getChartSource } from "./chartSlots.fixtures";
import type { WrappedTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Stable identity for the geospatial wrapping tests. */
export const GEOSPATIAL_REGISTRATION_PRESET = "coordinate-frame-registration";

/** Builds a baseline wrapped slot. */
export function createRegistrationWrappedSlot(): WrappedTextSlot & {
  fontSize: 16;
} {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  return {
    item: GEOSPATIAL_REGISTRATION_PRESET,
    slotId: "copy.context",
    fieldPath: ["copy", "context"],
    tokenPath: "text.graphic.data",
    role: theme.semantic.text.graphic.data,
    policy: "wrap",
    text: "One two three four five six",
    fontSize: 16,
    width: 85,
    maxLines: 6,
    x: 400,
    y: 200,
    anchor: "end",
    availableBounds: { x: 0, y: 0, width: 960, height: 600 },
    normalizeWhitespace: true,
    breakLongWords: true,
  };
}

/** FitText props produced for a wrapped registration text slot. */
export type RegistrationFitOptions = {
  text: string;
  role: WrappedTextSlot["role"];
  fontSize: 16;
  width: number;
  maxLines: number;
  x: number;
  y: number;
  anchor: WrappedTextSlot["anchor"];
  normalizeWhitespace: WrappedTextSlot["normalizeWhitespace"];
  breakLongWords: WrappedTextSlot["breakLongWords"];
  slotContext: WrappedTextSlot & { fontSize: 16; checked: true };
};

/** Builds FitText layout options for a wrapped registration slot. */
export function createRegistrationFitOptions(
  slot: WrappedTextSlot & { fontSize: 16 },
): RegistrationFitOptions {
  return {
    text: slot.text,
    role: slot.role,
    fontSize: slot.fontSize,
    width: slot.width,
    maxLines: slot.maxLines,
    x: slot.x,
    y: slot.y,
    anchor: slot.anchor,
    normalizeWhitespace: slot.normalizeWhitespace,
    breakLongWords: slot.breakLongWords,
    slotContext: { ...slot, checked: true as const },
  };
}
