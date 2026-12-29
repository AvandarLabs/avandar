import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { CoordinatorPose } from "../fundingScene/getCoordinatorFromPlan";
import type { ReactNode } from "react";

/** The elbow, from the body and from the hand. */
const ELBOW = { x: -12, y: -4 };

type Props = { pose: CoordinatorPose; look: FundingLook };

/** The coordinator's arm, and the hand that holds the bracket. */
export function CoordinatorArm({
  pose: { body, hand },
  look,
}: Readonly<Props>): ReactNode {
  const { shape: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  return (
    <>
      <g data-coordinator-arm>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${body.x} ${body.y} L${body.x + ELBOW.x} ${hand.y + ELBOW.y} L${hand.x} ${hand.y}`,
          }}
          profile={profile}
          stroke={look.coordinator}
          strokeWidth={look.lines.bracket}
        />
      </g>
      <circle
        data-coordinator-hand
        cx={hand.x}
        cy={hand.y}
        r={3}
        fill={look.coordinator}
      />
    </>
  );
}
