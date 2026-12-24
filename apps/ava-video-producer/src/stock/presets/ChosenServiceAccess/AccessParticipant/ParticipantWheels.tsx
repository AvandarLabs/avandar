import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { WHEELS, type AccessParticipantPose } from "./getAccessParticipantPose";
import type { ReactNode } from "react";

type Props = { wheels: AccessParticipantPose["wheels"]; accent: string };

/** How far the spoke reaches that shows how the big wheel turns. */
const SPOKE = 15;

/** The wheels of a wheelchair. The big one turns as far as it rolls. */
export function ParticipantWheels({
  wheels: { rear, front, turn },
  accent,
}: Readonly<Props>): ReactNode {
  const strokeWidth = useCappedStroke("default");
  return (
    <g fill="none" stroke={accent} strokeWidth={strokeWidth}>
      <circle
        data-participant-wheel="rear"
        cx={rear.x}
        cy={rear.y}
        r={WHEELS.rear.radius}
      />
      <circle
        data-participant-wheel="front"
        cx={front.x}
        cy={front.y}
        r={WHEELS.front.radius}
      />
      <path
        d={`M${rear.x} ${rear.y} L${rear.x + Math.cos(turn) * SPOKE} ${rear.y + Math.sin(turn) * SPOKE}`}
      />
    </g>
  );
}
