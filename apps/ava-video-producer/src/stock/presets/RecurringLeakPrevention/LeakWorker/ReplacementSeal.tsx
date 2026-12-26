import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SEAL } from "../leakLayout.constants";
import type { LeakScene } from "../useLeakScene";
import type { ReactNode } from "react";

/** The new seal, from the worker's hand to its place around the joint. */
export function ReplacementSeal({
  seal,
  accent,
}: Readonly<Pick<LeakScene, "seal"> & { accent: string }>): ReactNode {
  const { corner, color, alpha } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyRect
      data-replacement-seal="true"
      x={seal.x - SEAL.width / 2}
      y={seal.y - SEAL.height / 2}
      width={SEAL.width}
      height={SEAL.height}
      rx={Math.min(scales.corner(corner.chip), SEAL.width / 2)}
      stroke={accent}
      strokeWidth={useCappedStroke("emphasis")}
      fill={color.surface}
      fillOpacity={alpha.ghost}
    />
  );
}
