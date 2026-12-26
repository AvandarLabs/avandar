import { CohortLabel } from "./CohortLabel";
import { getRowY } from "./cohortLayoutHelpers";
import { CohortRecords } from "./CohortRecords";
import { CohortTrack } from "./CohortTrack";
import { MissedAndReturned } from "./MissedAndReturned";
import { PassingPerson } from "./PassingPerson";
import { getVisitStates } from "./visitStateHelpers";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ColumnCues } from "./getCohortSchedule";
import type { ReactNode } from "react";

type Props = {
  /** The graphic on the page. */
  id: string;
  input: Input;
  row: number;
  frame: number;
  accent: string;
  schedule: readonly ColumnCues[];
};

/** Under the middle of the figure, for one line or for two around it. */
const NAME = { x: 32, dy: 5, width: 215, room: 22, maxLines: 2 };

/** One person's name, records and figure, always in the same row. */
export function CohortRow({
  id,
  input,
  row,
  frame,
  accent,
  schedule,
}: Readonly<Props>): ReactNode {
  const { visits, participants, emphasis } = input;
  const participant = participants[row];
  const states = getVisitStates({ visits, participant });
  const y = getRowY(row);
  const cues = { frame, row, states, schedule };
  const shared = { participantId: participant.id, y, accent, ...cues };
  return (
    <>
      <CohortLabel
        text={participant.label}
        fit={{
          slotId: `participants.${row}.label`,
          fieldPath: ["participants", row, "label"],
        }}
        x={NAME.x}
        y={y + NAME.dy}
        bottom={y + NAME.dy + NAME.room}
        width={NAME.width}
        maxLines={NAME.maxLines}
        hold="middle"
      />
      <CohortTrack y={y} />
      <CohortRecords {...shared} input={input} />
      {emphasis === "missed-and-returned" ? (
        <MissedAndReturned {...shared} visits={visits} />
      ) : undefined}
      <PassingPerson {...shared} id={`${id}-row-${row}`} />
    </>
  );
}
