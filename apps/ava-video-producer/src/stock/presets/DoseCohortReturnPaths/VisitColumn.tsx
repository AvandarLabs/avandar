import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getIntroOpacity } from "./getIntroOpacity";
import { VisitFraction } from "./VisitFraction";
import { VisitHeader } from "./VisitHeader";
import { getVisitStates } from "./visitStateHelpers";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ColumnCues } from "./getCohortSchedule";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  cues: ColumnCues;
};

/** A visit's name from the start, and its fraction once it is known. */
export function VisitColumn({
  input: { visits, participants, showFractions },
  index,
  frame,
  accent,
  cues: { fraction },
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { id, label } = visits[index];
  const numRecorded = participants.filter((participant) => {
    return getVisitStates({ visits, participant })[index] === "recorded";
  }).length;
  return (
    <g
      data-visit={id}
      data-denominator={participants.length}
      opacity={getIntroOpacity({
        frame,
        index,
        numItems: visits.length,
        motion,
      })}
    >
      <VisitHeader {...{ label, index }} />
      {showFractions && frame > fraction.start ? (
        <g
          opacity={getSteadyProgress({
            frame,
            from: fraction.start,
            to: fraction.end,
            easing: motion.reveal.easing,
          })}
        >
          <VisitFraction
            visitId={id}
            numPeople={participants.length}
            {...{ index, numRecorded, accent }}
          />
        </g>
      ) : undefined}
    </g>
  );
}
