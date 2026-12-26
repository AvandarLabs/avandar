import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LIST } from "../registrationPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  /** The middle of both marks. */
  x: number;
  isLit: boolean;
  color: string;
};

/** From the middle of a mark to the line that joins it to the other one. */
const LINE_GAPS = { source: 13, target: 16 } as const;

/** The line that joins the two marks, in the accent once both are there. */
export function RailLine({ x, isLit, color }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  return (
    <g data-rail={isLit ? "lit" : "waiting"}>
      <SteadyShape
        shape={{
          kind: "line",
          x1: x,
          y1: LIST.middle.source + LINE_GAPS.source,
          x2: x,
          y2: LIST.middle.target - LINE_GAPS.target,
        }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
