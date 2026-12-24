import { getParticipantArmShape } from "./getParticipantArmShape";
import { ParticipantLimb } from "./ParticipantLimb";
import type { ServicePlace } from "../getServiceAccessLayout/getServiceAccessLayout";
import type { ReactNode } from "react";

type Props = {
  shoulder: ServicePlace;
  hand: ServicePlace;
  accent: string;
  /** The service the arm points at, while it does. */
  pointsAt: string | undefined;
};

const HAND_RADIUS = 3;

/** The arm that points at the chosen door, and then pushes the near wheel. */
export function ParticipantNearArm({
  shoulder,
  hand,
  accent,
  pointsAt,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ParticipantLimb
        accent={accent}
        data-participant-arm
        data-choice-point={pointsAt}
        shape={getParticipantArmShape({ shoulder, hand })}
      />
      <circle
        data-participant-hand
        cx={hand.x}
        cy={hand.y}
        r={HAND_RADIUS}
        fill={accent}
      />
    </>
  );
}
