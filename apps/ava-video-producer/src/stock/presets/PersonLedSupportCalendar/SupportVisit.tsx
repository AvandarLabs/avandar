import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlannerCard } from "./PlannerCard";
import { PLANNER_CUES } from "./plannerCues";
import { TAB, type PlannerBox } from "./plannerPlaces";
import type { Visit } from "./getVisitFromInput";
import type { ReactNode } from "react";

type Props = {
  visit: Visit;
  /** Where its card is on this frame. */
  place: PlannerBox;
  frame: number;
  accent: string;
  showOriginal: boolean;
};

/**
 * The visit with its tab, a proposal until the time is agreed. It may leave an
 * empty outline where it was proposed first, which comes as the visit leaves.
 */
export function SupportVisit({
  visit: { commitment, index, proposed },
  place,
  frame,
  accent,
  showOriginal,
}: Readonly<Props>): ReactNode {
  const { color, dash, alpha } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {showOriginal ? (
        <CueFadeIn
          frame={frame}
          cue={PLANNER_CUES.moved}
          last={PLANNER_CUES.docked}
          step="reveal"
        >
          <g opacity={alpha.dimmed}>
            <SteadyRect
              data-proposal-ghost={commitment.id}
              {...proposed}
              fill="none"
              stroke={color.text}
              strokeDasharray={dash.pending.join(" ")}
            />
          </g>
        </CueFadeIn>
      ) : undefined}
      <rect
        data-visit-tab=""
        x={place.x + (place.width - TAB.width) / 2}
        y={place.y - TAB.rise - TAB.height / 2}
        width={TAB.width}
        height={TAB.height}
        fill={accent}
      />
      <PlannerCard
        {...{ commitment, index }}
        box={place}
        color={accent}
        isProposal={frame < PLANNER_CUES.agreed}
      />
    </g>
  );
}
