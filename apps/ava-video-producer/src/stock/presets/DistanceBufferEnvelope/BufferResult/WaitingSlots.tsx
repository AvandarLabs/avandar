import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getResultPoint } from "../bufferLayout.constants";
import { SmallMark } from "../SmallMark";
import type { ReactNode } from "react";

type Props = { numSlots: number; stroke: string };

/** Small enough that a copy covers the place it lands in. */
const RADIUS = 6.5;

/** The empty places of a result that is still open. */
export function WaitingSlots({ numSlots, stroke }: Readonly<Props>): ReactNode {
  const { dash } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {Array.from({ length: numSlots }, (_, rank) => {
        const { x, y } = getResultPoint(rank);
        return (
          <SmallMark
            key={rank}
            data-waiting-slot=""
            shape={{ kind: "circle", cx: x, cy: y, r: RADIUS }}
            stroke={stroke}
            strokeDasharray={dash.pending.join(" ")}
          />
        );
      })}
    </g>
  );
}
