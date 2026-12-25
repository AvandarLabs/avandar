import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { PeriodLabel } from "./PeriodLabel";
import { SheetKey } from "./SheetKey";
import type { Input } from "../ReturningLearnerWorktable.schema";
import type { ReturnScene } from "../useReturnScene";
import type { ReturnType } from "../useReturnType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  input: Input;
  stage: ReturnScene["stage"];
  type: ReturnType;
};

const RETAINED = { x: 32, y: 80, width: 180, maxLines: 5, bottom: 126 };
const CAPTION = { x: 32, y: 588, width: 896, maxLines: 1, bottom: 596 };

/** The period the learner is in, and which sheets of earlier work there are. */
export function ReturnHeader({
  frame,
  accent,
  input: { activityLabels, caption, periodLabels, priorWork },
  stage,
  type,
}: Readonly<Props>): ReactNode {
  const captionRoom = { ...CAPTION, text: caption };
  const captionType = useRoomyType({ step: "3xs", rooms: [captionRoom] });
  return (
    <>
      <PeriodLabel
        {...{ frame, stage }}
        text={periodLabels[stage]}
        type={type.period}
      />
      <RoomyLabel
        {...RETAINED}
        text={activityLabels.retained}
        type={type.label}
        fit={{
          slotId: "activityLabels.retained",
          fieldPath: ["activityLabels", "retained"],
        }}
      />
      {priorWork.map((work, index) => {
        return (
          <SheetKey key={work.id} {...{ accent, index, type }} work={work} />
        );
      })}
      <RoomyLabel
        {...captionRoom}
        type={captionType}
        fit={{ slotId: "caption", fieldPath: ["caption"] }}
      />
    </>
  );
}
