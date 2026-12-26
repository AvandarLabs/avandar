import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CohortRecord } from "./CohortRecord";
import { isRecordEmphasized } from "./isRecordEmphasized";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ColumnCues } from "./getCohortSchedule";
import type { VisitState } from "./visitStateHelpers";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  participantId: string;
  states: readonly VisitState[];
  row: number;
  y: number;
  frame: number;
  accent: string;
  schedule: readonly ColumnCues[];
};

/** Everything known about one person so far, in visit order. */
export function CohortRecords({
  input: { visits, emphasis },
  participantId,
  states,
  row,
  y,
  frame,
  accent,
  schedule,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return visits.map(({ id }, visitIndex) => {
    const isAccented = isRecordEmphasized({ emphasis, states, visitIndex });
    return (
      <CohortRecord
        key={id}
        {...{ participantId, visitIndex, y, frame }}
        visitId={id}
        state={states[visitIndex]}
        cues={schedule[visitIndex].rows[row]}
        color={isAccented ? accent : color.textMuted}
      />
    );
  });
}
