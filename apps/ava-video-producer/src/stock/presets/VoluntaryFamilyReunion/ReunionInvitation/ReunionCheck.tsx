import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { x: number; y: number; color: string };

/** The check a lead sets on the group's invitation. */
export function ReunionCheck({ x, y, color }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  return (
    <g data-acceptance-mark>
      <SteadyShape
        shape={{ kind: "path", d: `M${x} ${y} l6 6 l12 -17` }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
