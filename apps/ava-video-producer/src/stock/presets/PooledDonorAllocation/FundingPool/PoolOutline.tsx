import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { POOL } from "../fundingStage.constants";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { ReactNode } from "react";

/** The roundest corner that still goes around the name of the pool. */
const LARGEST_CORNER = 28;

/** The line around the pool, with an opening over the credits. */
function _getOutline(corner: number): string {
  const { left, mouth, right, top, bottom } = POOL;
  const [inner, low] = [corner, bottom - corner];
  return [
    `M${mouth} ${top} H${left + inner} Q${left} ${top} ${left} ${top + inner}`,
    `V${low} Q${left} ${bottom} ${left + inner} ${bottom}`,
    `H${right - inner} Q${right} ${bottom} ${right} ${low} V${top}`,
    `M${mouth} ${top} V${bottom}`,
  ].join(" ");
}

type Props = { look: FundingLook };

/** What the credits of all donors lie in, open at the top. */
export function PoolOutline({ look }: Readonly<Props>): ReactNode {
  const { sketch, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { left, right, top, bottom } = POOL;
  const height = bottom - top;
  const radius = Math.min(scales.corner(corner.card), LARGEST_CORNER);
  return (
    <g data-funding-pool>
      <SteadyRect
        {...{ x: left, y: top, width: right - left, height }}
        rx={radius}
        fill={look.accent}
        fillOpacity={look.poolTint}
        stroke="none"
      />
      <SteadyShape
        shape={{ kind: "path", d: _getOutline(radius) }}
        profile={sketch.shape}
        stroke={look.frame}
        strokeWidth={look.lines.pool}
      />
    </g>
  );
}
