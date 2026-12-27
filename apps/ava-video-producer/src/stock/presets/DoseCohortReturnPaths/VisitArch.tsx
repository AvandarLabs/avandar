import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELL } from "./cohortLayoutHelpers";
import type { ReactNode } from "react";

type Props = { participantId: string; visitId: string; x: number; y: number };

/** The legs, where they turn into the top, and what pulls the top up. */
const ARCH = { foot: 13, shoulder: -8, crown: -28 };

/** The arch a person enters at a recorded visit. */
export function VisitArch({
  participantId,
  visitId,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const [left, right] = [x - CELL.reach, x + CELL.reach];
  const [foot, shoulder] = [y + ARCH.foot, y + ARCH.shoulder];
  return (
    <g data-visit-arch={participantId} data-arch-visit={visitId}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left} ${foot} V${shoulder} Q${x} ${y + ARCH.crown} ${right} ${shoulder} V${foot}`,
        }}
        profile={sketch.shape}
        stroke={color.line}
        fill="none"
      />
    </g>
  );
}
