import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoordinatorArm } from "./CoordinatorArm";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { CoordinatorPose } from "../fundingScene/getCoordinatorFromPlan";
import type { ReactNode } from "react";

const PERSON_SIZE = 32;

type Props = { pose: CoordinatorPose; look: FundingLook };

/** The coordinator, who takes one batch after the other to its request. */
export function AllocationCoordinator({
  pose,
  look,
}: Readonly<Props>): ReactNode {
  const { shape: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  const { body, hand, width, height } = pose;
  const [left, top] = [hand.x - width, hand.y - height];
  return (
    <g>
      <PersonGlyph
        x={body.x}
        y={body.y}
        size={PERSON_SIZE}
        role="facilitator"
        color={look.coordinator}
        omittedArms="left"
      />
      <CoordinatorArm pose={pose} look={look} />
      <g data-allocation-scoop>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${left} ${top} L${left} ${hand.y} L${hand.x} ${hand.y} L${hand.x} ${top}`,
          }}
          profile={profile}
          stroke={look.coordinator}
          strokeWidth={look.lines.bracket}
          opacity={width > 0 ? 1 : 0}
        />
      </g>
    </g>
  );
}
