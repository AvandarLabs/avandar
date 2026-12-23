import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BallotId } from "./BallotId";
import type { TallyPaperPose } from "../ballotScene/getTallyPaperPose";
import type { ReactNode } from "react";

type Props = {
  paper: TallyPaperPose;
  /** Place in the counting order, which says nothing about the resident. */
  rank: number;
  /** Lines the ID may take. */
  maxLines: number;
  /** Bare canvas to the next paper, which an outline may not fill. */
  slotGap: number;
  accent: string;
  /** Clip that ends at the opening the paper comes out of. */
  openingClipId: string;
};

/** The paper's colors and lines, which stay neutral until it is counted. */
function usePaperStyle({
  paper: { ballot, isSettled },
  slotGap,
  accent,
}: Readonly<Pick<Props, "paper" | "slotGap" | "accent">>): {
  stroke: string;
  strokeWidth: number;
  rx: number;
} {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const settledColor =
    ballot.projectId === null ? tokens.color.highlight : accent;
  return {
    stroke: isSettled ? settledColor : tokens.color.textMuted,
    strokeWidth: Math.min(scales.stroke(tokens.stroke.hairline), slotGap),
    rx: scales.corner(3),
  };
}

/**
 * One paper of the count. It is blank until it lies unfolded in its lane, then
 * shows its ballot ID in the color of a choice or of an abstention.
 */
export function BallotPaper({
  rank,
  maxLines,
  openingClipId,
  ...props
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const style = usePaperStyle(props);
  const { ballot, fieldIndex, rect, isEmerging, isSettled } = props.paper;
  const { x, y, width, height } = rect;
  const enclosure = { radius: style.rx, stroke: style.strokeWidth / 2 };
  return (
    <g
      data-ballot={ballot.id}
      data-choice={ballot.projectId === null ? "abstained" : "cast"}
      clipPath={isEmerging ? `url(#${openingClipId})` : undefined}
    >
      <SteadyRect
        data-paper={ballot.id}
        {...{ x, y, width, height }}
        {...style}
        fill={tokens.color.surface}
      />
      {isSettled ? (
        <BallotId
          id={ballot.id}
          maxLines={maxLines}
          fit={{
            slotId: `papers.${rank}.id`,
            fieldPath: ["ballots", fieldIndex, "id"],
            container: { left: x, top: y, width, height, ...enclosure },
          }}
        />
      ) : undefined}
    </g>
  );
}
