import { ClassroomCheckedLabel } from "./ClassroomCheckedLabel";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; hasBoard: boolean };
/** Classroom Board Text for the authored scene. */
export function ClassroomBoardText({
  frame,
  hasBoard,
}: Readonly<Props>): ReactNode {
  const slotId = !hasBoard
    ? "activity.boardText"
    : frame >= 72
      ? "activity.boardText.after"
      : "activity.boardText.before";
  return <ClassroomCheckedLabel slotId={slotId} />;
}
