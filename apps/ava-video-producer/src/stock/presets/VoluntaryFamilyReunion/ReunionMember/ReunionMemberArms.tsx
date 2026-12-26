import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REUNION_PLACES } from "../reunionPlaces.constants";
import type { ReunionPose } from "../useReunionPose";
import type { ReactNode } from "react";

type Props = { pose: ReunionPose; accent: string };

const SHOULDER = REUNION_PLACES.person - 36;
const HAND_RADIUS = 3;

/** Both arms, each with its own hand. The right one goes to the check. */
export function ReunionMemberArms({
  pose,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const { x, isAccepting, rightArm, leftArm } = pose;
  const d = [rightArm, leftArm]
    .map((arm) => {
      return `M${x} ${SHOULDER} L${arm.elbow.x} ${arm.elbow.y} L${arm.hand.x} ${arm.hand.y}`;
    })
    .join(" ");
  return (
    <>
      <g data-greeting-arm>
        <SteadyShape
          shape={{ kind: "path", d }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <circle
        data-accepting-hand={isAccepting ? "" : undefined}
        cx={rightArm.hand.x}
        cy={rightArm.hand.y}
        r={HAND_RADIUS}
        fill={accent}
      />
      <circle
        cx={leftArm.hand.x}
        cy={leftArm.hand.y}
        r={HAND_RADIUS}
        fill={accent}
      />
    </>
  );
}
