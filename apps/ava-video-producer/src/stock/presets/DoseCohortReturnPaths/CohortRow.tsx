import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CohortLabel } from "./CohortLabel";
import { getRowY } from "./cohortLayout";
import { CohortPerson } from "./CohortPerson";
import { CohortRecords } from "./CohortRecords";
import { CohortTrack } from "./CohortTrack";
import { getPersonX } from "./getPersonX";
import { getVisitStates } from "./getVisitStates";
import { ReturnStress } from "./ReturnStress";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ColumnCues } from "./getCohortSchedule";
import type { ReactNode } from "react";

type Props = {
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
  input,
  row,
  frame,
  accent,
  schedule,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { visits, participants, emphasis } = input;
  const participant = participants[row];
  const states = getVisitStates({ visits, participant });
  const y = getRowY(row);
  const shared = { participantId: participant.id, y, frame };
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
      <CohortRecords
        {...shared}
        {...{ input, states, row, accent, schedule }}
      />
      {emphasis === "missed-and-returned" ? (
        <ReturnStress {...shared} {...{ states, row, accent, schedule }} />
      ) : undefined}
      <CohortPerson
        id={participant.id}
        x={getPersonX({ frame, row, states, schedule, motion })}
        {...{ y, accent }}
      />
    </>
  );
}
