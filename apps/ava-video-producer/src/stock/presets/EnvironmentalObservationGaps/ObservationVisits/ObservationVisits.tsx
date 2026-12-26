import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { useLabelStacks } from "../../../primitives/useLabelStacks/useLabelStacks";
import { OBSERVATION_CUES } from "../observationCues.constants";
import { ObservationVisit } from "./ObservationVisit";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ObservationContact } from "../makeObservationLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  contacts: readonly ObservationContact[];
};

const HEADS = [
  { field: "fieldCheck", x: 32 },
  { field: "pointSupport", x: 498 },
] as const;
const HEAD = { y: 486, bottom: 508, width: 430, maxLines: 3 };
/** One column for each visit, in the order of the input. */
const COLUMN = { x: 32, step: 310, y: 526, bottom: 599, width: 250 };

/**
 * What each visit found, under the words for what a single place can say. A
 * visit gets its row on the frame its ring gets its place.
 */
export function ObservationVisits({
  input: { copy, metric },
  frame,
  contacts,
}: Readonly<Props>): ReactNode {
  const heads = HEADS.map(({ field, x }) => {
    return { ...HEAD, x, text: copy[field], field };
  });
  const type = useRoomyType({ step: "xs", rooms: heads });
  const { y, bottom, width } = COLUMN;
  const stacks = contacts.map(({ value, label }) => {
    const reading = `${value} ${metric.unit}`.trim();
    return { rows: [[reading], [label]], y, bottom, width };
  });
  const rooms = useLabelStacks(stacks);
  const { team: cue, contact: last } = OBSERVATION_CUES;
  return contacts.length === 0 ? undefined : (
    <>
      <CueFadeIn {...{ frame, cue, last }} step="press">
        {heads.map(({ field, ...head }) => {
          const fieldPath = ["copy", field];
          const fit = { slotId: fieldPath.join("."), fieldPath };
          return <RoomyLabel key={field} {...{ ...head, type, fit }} />;
        })}
      </CueFadeIn>
      {contacts.map(({ id, index, label, frame: contact }, visit) => {
        return frame < contact ? undefined : (
          <ObservationVisit
            key={id}
            {...{ index, label }}
            reading={stacks[visit].rows[0][0]}
            rooms={rooms[visit]}
            x={COLUMN.x + index * COLUMN.step}
          />
        );
      })}
    </>
  );
}
