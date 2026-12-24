import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { Point } from "../fundingRoute/fundingRoute";
import type { ReactNode } from "react";

type Props = {
  donorIndex: number;
  /** The hand under the high end of the tray. */
  hand: Point;
  shoulder: Point;
  look: FundingLook;
};

/** The donor's arm, up to the hand that tips the tray. */
export function DonorArm({
  donorIndex,
  hand,
  shoulder,
  look,
}: Readonly<Props>): ReactNode {
  const { shape: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  return (
    <>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${shoulder.x} ${shoulder.y} L${hand.x} ${hand.y}`,
        }}
        profile={profile}
        stroke={look.person}
        strokeWidth={look.lines.tray}
      />
      <circle
        data-donor-hand={donorIndex}
        cx={hand.x}
        cy={hand.y}
        r={3}
        fill={look.person}
      />
    </>
  );
}
