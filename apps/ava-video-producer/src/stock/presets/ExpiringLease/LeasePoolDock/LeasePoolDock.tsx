import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { LEASE_POOL } from "../leaseShape";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

const DOCK = {
  kind: "circle",
  cx: LEASE_POOL.x,
  cy: LEASE_POOL.y,
  r: 34,
} as const;
type Props = {
  frame: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};
/** Draws the pool dock that receives the returning lease token. */
export function LeasePoolDock({
  frame,
  tokens,
  scales,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <g data-neutral-dock="pool">
        <SteadyShape
          shape={DOCK}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={tokens.color.line}
          strokeWidth={Math.min(8, scales.stroke(tokens.stroke.emphasis))}
          opacity={Number(frame >= 12)}
        />
      </g>
    </>
  );
}
