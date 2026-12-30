import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHIP_SIZE } from "./getChipSides";
import type { ReactNode } from "react";

type Props = {
  /** Its center. */
  x: number;
  y: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
};

/** How far `SteadyRect` lets a hand-drawn outline leave its place. */
const HAND_DRAWN_STRAY = 1.5;

/** The box of `CaseNumber`. No line of it reaches outside the chip's size. */
export function CaseNumberBox({ x, y, ...paint }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const stray = sketch.box.roughness > 0 ? HAND_DRAWN_STRAY : 0;
  const size = CHIP_SIZE - paint.strokeWidth - 2 * stray;
  return (
    <SteadyRect
      {...paint}
      x={x - size / 2}
      y={y - size / 2}
      width={size}
      height={size}
      rx={Math.min(scales.corner(3), size / 2)}
    />
  );
}
