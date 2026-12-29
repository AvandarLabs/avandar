import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** A rounder corner would cut into the room's name. */
const ROUNDEST = 45;

/** How round the corners of both rooms are. */
export function useRoomRadius(): number {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return Math.min(scales.corner(corner.panel), ROUNDEST);
}
