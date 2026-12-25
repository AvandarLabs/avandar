import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HEAVIEST_EDGE, LOCK_CORNER } from "./lockLayout.constants";
import type { TextFitHint } from "../../textFit/textFit.types";

/** The upper left corner and the size of a card. */
export type LockBox = { x: number; y: number; width: number; height: number };

/** The corner and edge of a card, and the room inside them for its words. */
export function useLockCardOutline({
  x,
  y,
  width,
  height,
}: Readonly<LockBox>): {
  radius: number;
  strokeWidth: number;
  container: NonNullable<TextFitHint["container"]>;
} {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST_EDGE);
  const radius = scales.corner(LOCK_CORNER);
  const stroke = strokeWidth / 2;
  const container = { left: x, top: y, width, height, radius, stroke };
  return { radius, strokeWidth, container };
}
