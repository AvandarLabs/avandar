import { useSetAsideInk } from "../../../primitives/RoomyLabel/useSetAsideInk";
import { PushdownNote } from "./PushdownNote";
import { VerdictMark } from "./VerdictMark";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  rowId: string;
  rowIndex: number;
  isMatch: boolean;
  accent: string;
  /** The left edge of the words of a row that stays, if there is room. */
  noteLeft: number | undefined;
  box: TextFitContainer;
};

/** What the condition makes of a row, beside its value. */
export function PushdownVerdict({
  rowId,
  rowIndex,
  isMatch,
  accent,
  noteLeft,
  box,
}: Readonly<Props>): ReactNode {
  const stopped = useSetAsideInk();
  const color = isMatch ? accent : stopped;
  const y = box.top + box.height / 2;
  return (
    <>
      <VerdictMark
        {...{ rowId, isMatch, color }}
        y={box.top + box.height / 2}
      />
      {isMatch || noteLeft === undefined ? undefined : (
        <PushdownNote {...{ box, rowIndex, color }} x={noteLeft} />
      )}
    </>
  );
}
