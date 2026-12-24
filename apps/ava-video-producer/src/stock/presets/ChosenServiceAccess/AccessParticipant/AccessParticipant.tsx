import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { getAccessParticipantPose } from "./getAccessParticipantPose";
import { getParticipantArmShape } from "./getParticipantArmShape";
import { ParticipantLimb } from "./ParticipantLimb";
import { ParticipantNearArm } from "./ParticipantNearArm";
import { ParticipantWheels } from "./ParticipantWheels";
import type { SketchShape } from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ServiceAccessLayout } from "../getServiceAccessLayout/getServiceAccessLayout";
import type { ServiceAccessMoment } from "../getServiceAccessMoment/getServiceAccessMoment";
import type { AccessParticipantPose } from "./getAccessParticipantPose";
import type { ReactNode } from "react";

type Props = {
  mobility: Input["participantMobility"];
  layout: ServiceAccessLayout;
  moment: ServiceAccessMoment;
  frame: number;
  accent: string;
};

const HEAD = { height: 55, radius: 8 };

/** The torso with the legs: seated with a foot on the wheel, or standing. */
function _getBody({
  mobility,
  pose: { x, y, wheels, feet },
}: Readonly<{
  mobility: Input["participantMobility"];
  pose: AccessParticipantPose;
}>): SketchShape {
  const [left, right] = feet;
  const d =
    mobility === "wheelchair"
      ? `M${x} ${y - 45} V${y - 22} H${x + 20} L${x + 26} ${wheels.front.y}`
      : `M${x} ${y - 45} V${y - 20} L${left.x} ${left.y} M${x} ${y - 20} L${right.x} ${right.y}`;
  return { kind: "path", d };
}

/**
 * The person who points at the service they choose, waits, and then goes in
 * on their own, walking or pushing their own wheels.
 */
export function AccessParticipant({
  mobility,
  layout,
  moment,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const wheelStroke = useCappedStroke("default");
  const pose = getAccessParticipantPose({
    ...{ mobility, layout, moment, frame, wheelStroke },
  });
  const { x, y, shoulder, nearHand, farHand } = pose;
  return (
    <g
      data-participant-position={moment.entering === 1 ? "inside" : "outside"}
      data-x={x}
      data-y={y}
    >
      <ParticipantLimb
        accent={accent}
        shape={{ kind: "circle", cx: x, cy: y - HEAD.height, r: HEAD.radius }}
      />
      <ParticipantLimb
        accent={accent}
        data-participant-body
        shape={_getBody({ mobility, pose })}
      />
      <ParticipantLimb
        accent={accent}
        data-participant-far-arm
        shape={getParticipantArmShape({ shoulder, hand: farHand })}
      />
      {mobility === "wheelchair" ? (
        <ParticipantWheels wheels={pose.wheels} accent={accent} />
      ) : undefined}
      <ParticipantNearArm
        shoulder={shoulder}
        hand={nearHand}
        accent={accent}
        pointsAt={moment.isChoosing ? layout.chosen.id : undefined}
      />
    </g>
  );
}
