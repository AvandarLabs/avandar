import { DialogueCheckedLabel } from "./DialogueCheckedLabel";
import type { Input } from "./InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  turnIndex: number;
  interpreted: boolean;
  x: number;
  y: number;
};

/** Speaker, authored language and exact wording share one readable bubble. */
export function DialogueWording({
  turnIndex,
  interpreted,
}: Readonly<Props>): ReactNode {
  const prefix = `turns.${turnIndex}.${interpreted ? "interpreted" : "original"}`;
  return (
    <g>
      <DialogueCheckedLabel slotId={`${prefix}.speaker`} />
      <DialogueCheckedLabel slotId={`${prefix}.language`} />
      <DialogueCheckedLabel slotId={`${prefix}.text`} />
    </g>
  );
}
