import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRAY } from "../fundingStage.constants";
import { DonorArm } from "./DonorArm";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { DonorColumn } from "../fundingPlan/getDonorColumnsFromInput";
import type { ReactNode } from "react";

const TRAY_Y = TRAY.creditY + TRAY.drop;
/** The donor, under the high end of the tray. */
const PERSON = { size: 26, aside: 3, y: 188, shoulder: 186 };
/** The edge at the hand that keeps the credits on the tray. */
const RIM = 6;

type Props = {
  column: DonorColumn;
  donorIndex: number;
  /** From level at 0 to tipped at 1. */
  tip: number;
  look: FundingLook;
};

/** A donor, who lifts one end of the tray until the credits slide off it. */
export function DonorTray({
  column: { handX, side, length },
  donorIndex,
  tip,
  look,
}: Readonly<Props>): ReactNode {
  const { shape: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  const angle = tip * TRAY.tipped;
  const end = {
    x: handX + side * length * Math.cos(angle),
    y: TRAY_Y + length * Math.sin(angle),
  };
  const personX = handX + side * PERSON.aside;
  return (
    <g>
      <PersonGlyph
        x={personX}
        y={PERSON.y}
        size={PERSON.size}
        color={look.person}
      />
      <g data-donor-tray={donorIndex}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${handX} ${TRAY_Y - RIM} L${handX} ${TRAY_Y} L${end.x} ${end.y}`,
          }}
          profile={profile}
          stroke={look.frame}
          strokeWidth={look.lines.tray}
        />
      </g>
      <DonorArm
        donorIndex={donorIndex}
        hand={{ x: handX, y: TRAY_Y }}
        shoulder={{ x: personX - side * 6, y: PERSON.shoulder + 3 }}
        look={look}
      />
    </g>
  );
}
