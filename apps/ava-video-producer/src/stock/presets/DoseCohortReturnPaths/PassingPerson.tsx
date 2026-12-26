import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BehindMarks } from "./BehindMarks";
import { CohortPerson } from "./CohortPerson";
import { getPersonX } from "./getPersonX";
import type { ColumnCues } from "./getCohortSchedule";
import type { VisitState } from "./visitStateHelpers";
import type { ReactNode } from "react";

type Props = {
  /** Unique on the page. */
  id: string;
  participantId: string;
  states: readonly VisitState[];
  row: number;
  y: number;
  frame: number;
  accent: string;
  schedule: readonly ColumnCues[];
};

/** A person where they are now, behind the mark of any visit they pass. */
export function PassingPerson({
  id,
  participantId,
  states,
  row,
  y,
  frame,
  accent,
  schedule,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const x = getPersonX({ frame, row, states, schedule, motion });
  const cues = schedule.map(({ rows }) => {
    return rows[row];
  });
  return (
    <BehindMarks {...{ id, participantId, x, y, frame, cues, states }}>
      <CohortPerson id={participantId} {...{ x, y, accent }} />
    </BehindMarks>
  );
}
