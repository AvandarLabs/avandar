import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useQuietFill } from "./useQuietFill";
import { useSettledStroke } from "./useSettledStroke";
import { WORK_SLAB } from "./WorkSlabGeometry.constants";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  /** How far the pieces are apart, from 0 to 1. */
  separation: number;
};

/** The whole slab, quiet until its cuts give each piece a tint. */
export function OriginalWorkSlab({
  accent,
  separation,
}: Readonly<Props>): ReactNode {
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  const quietFill = useQuietFill();
  const strokeWidth = useSettledStroke();
  if (separation === 1) {
    return undefined;
  }
  return (
    <SteadyRect
      data-original-slab="true"
      x={WORK_SLAB.x}
      y={WORK_SLAB.y}
      width={WORK_SLAB.width}
      height={WORK_SLAB.height}
      {...quietFill}
      // The pieces carry the fill with them once they leave each other.
      fill={separation > 0 ? "none" : quietFill.fill}
      stroke={accent}
      strokeWidth={strokeWidth}
      strokeOpacity={alpha.ghost * (1 - separation)}
    />
  );
}
