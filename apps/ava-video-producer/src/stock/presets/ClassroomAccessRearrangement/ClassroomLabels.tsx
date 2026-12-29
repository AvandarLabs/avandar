import { useQuietInk } from "../../primitives/useQuietInk";
import { AdaptationLabels } from "./AdaptationLabels";
import { ClassroomRoster } from "./ClassroomRoster";
import { RoomLabel } from "./RoomLabel";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ClassroomSchedule } from "./getClassroomSchedule";
import type { ClassroomType } from "./useClassroomType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  schedule: ClassroomSchedule;
  type: ClassroomType;
};

/**
 * The words around the room. Each change is named when it is complete, and the
 * room gets its new name once it is settled.
 */
export function ClassroomLabels({
  input,
  frame,
  schedule,
  type,
}: Readonly<Props>): ReactNode {
  const quietInk = useQuietInk();
  const phaseField = frame < schedule.settled ? "before" : "after";
  return (
    <g>
      <RoomLabel
        {...{ type }}
        word="title"
        text={input.activity.label}
        fit={{ slotId: "activity.label", fieldPath: ["activity", "label"] }}
      />
      <RoomLabel
        {...{ type }}
        word="phase"
        text={input.phaseLabels[phaseField]}
        color={phaseField === "before" ? quietInk : undefined}
        fit={{
          slotId: `phaseLabels.${phaseField}`,
          fieldPath: ["phaseLabels", phaseField],
        }}
      />
      <AdaptationLabels
        {...{ frame, schedule, type }}
        adaptations={input.adaptations}
      />
      <RoomLabel
        {...{ type }}
        word="caption"
        text={input.caption}
        color={quietInk}
        fit={{ slotId: "caption", fieldPath: ["caption"] }}
      />
      <ClassroomRoster learners={input.learners} type={type.name} />
    </g>
  );
}
