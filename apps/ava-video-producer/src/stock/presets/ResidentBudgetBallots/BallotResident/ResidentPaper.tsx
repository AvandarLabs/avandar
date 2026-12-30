import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  FOLDED_PAPER,
  PAPER_GRIP,
  RESIDENT_ROW,
} from "../ballotScene/ballotScene.constants";
import { BallotHand } from "./BallotHand";
import { BallotMark } from "./BallotMark";
import type { ResidentPose } from "../ballotScene/getResidentPose";
import type { ReactNode } from "react";

type Props = {
  pose: ResidentPose;
  /** Top left corner of the paper. */
  corner: { x: number; y: number };
  /** The resident's place in the row. */
  index: number;
  /** Clip that ends at the edge the paper drops behind. */
  mouthClipId: string;
};

/** A paper on its way out of its resident's hand, folded and blank. */
export function ResidentPaper({
  pose,
  corner,
  index,
  mouthClipId,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y } = corner;
  const shoulderX = pose.x + RESIDENT_ROW.personOffset.x;
  const shoulderY = RESIDENT_ROW.top + RESIDENT_ROW.personOffset.y;
  return (
    <g clipPath={`url(#${mouthClipId})`}>
      {pose.isHolding ? (
        <BallotHand
          index={index}
          path={`M${shoulderX} ${shoulderY} L${x + PAPER_GRIP.x} ${y + PAPER_GRIP.y}`}
        />
      ) : undefined}
      <SteadyRect
        data-resident-paper={index}
        x={x}
        y={y}
        width={FOLDED_PAPER.width}
        height={FOLDED_PAPER.height}
        rx={scales.corner(3)}
        fill={tokens.color.surface}
        stroke={tokens.color.textMuted}
      />
      {pose.markOpacity > 0 ? (
        <BallotMark index={index} x={x} y={y} opacity={pose.markOpacity} />
      ) : undefined}
    </g>
  );
}
