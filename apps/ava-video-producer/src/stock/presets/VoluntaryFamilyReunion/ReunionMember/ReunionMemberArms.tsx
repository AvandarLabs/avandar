import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REUNION_PLACES } from "../reunionPlaces.constants";
import type { ReunionPose } from "../useReunionPose";
import type { ReactNode } from "react";

type Props = Readonly<{ pose: ReunionPose; accent: string }>;

const SHOULDER = REUNION_PLACES.person - 36;

/** Both arms and the hand that accepts or greets. */
export function ReunionMemberArms({ pose, accent }: Props): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const { x, side, isAccepting, rightArm, leftArm } = pose;
  const [front, back] = side === 1 ? [rightArm, leftArm] : [leftArm, rightArm];
  const { hand } = isAccepting ? rightArm : front;
  const d = [front, back]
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
        cx={hand.x}
        cy={hand.y}
        r={3}
        fill={accent}
      />
    </>
  );
}
