import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ZONE } from "../stationLayout.constants";
import type { OutlinePose } from "./getOutlinePose";
import type { ReactNode } from "react";

type Props = {
  /** The case it belongs to. */
  id: string;
  isHinge: boolean;
  pose: OutlinePose;
  /** The first baseline of the case. */
  y: number;
  accent: string;
};

/** The corner of the outline before the corner style scales it. */
const OUTLINE_CORNER = 2;

/** The empty outline of what was expected. */
export function ExpectedOutline({
  id,
  isHinge,
  pose: { edge, height, isFoldedBack },
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("default");
  const top = isFoldedBack ? -height : 0;
  return (
    <g data-expected-sheet={id} transform={`translate(${ZONE.x} ${y + edge})`}>
      <g data-hinge={isHinge} transform={`matrix(1 0 0 1 0 ${top})`}>
        <SteadyRect
          x={0}
          y={0}
          width={ZONE.width}
          height={height}
          rx={Math.min(scales.corner(OUTLINE_CORNER), height / 2)}
          fill="none"
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      </g>
    </g>
  );
}
