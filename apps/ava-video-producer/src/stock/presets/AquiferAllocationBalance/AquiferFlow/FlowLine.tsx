import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  owner: string;
  y: number;
  /** Where the water sets out. */
  from: number;
  /** How far its front has come. */
  tipX: number;
  color: string;
};

/** The arrowhead's length and half of its height. */
const TIP = { length: 14, reach: 8 };
/** The heaviest line that still leaves the arrowhead a head. */
const WIDEST = 9;

/** The water on its way across the border, with its front as an arrowhead. */
export function FlowLine({
  owner,
  y,
  from,
  tipX,
  color,
}: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const neck = Math.max(from, tipX - TIP.length);
  return (
    <>
      <g data-flow={owner}>
        {neck > from ? (
          <SteadyShape
            shape={{ kind: "path", d: `M${from} ${y} H${neck}` }}
            profile={sketch.shape}
            stroke={color}
            strokeWidth={Math.min(scales.stroke(stroke.heavy), WIDEST)}
          />
        ) : undefined}
      </g>
      <path
        data-flow-tip={owner}
        d={`M${neck} ${y - TIP.reach} L${tipX} ${y} L${neck} ${
          y + TIP.reach
        } Z`}
        fill={color}
      />
    </>
  );
}
