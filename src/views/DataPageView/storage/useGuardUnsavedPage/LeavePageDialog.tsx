import { Modal } from "@avandar/ui";
import { LeavePageDialogContent } from "./LeavePageDialogContent";
import { LeavePageDialogTitle } from "./LeavePageDialogTitle";
import type { ReactNode } from "react";

/** The question waiting for an author before dropping edits or leaving. */
export type LeavePageQuestion =
  | { kind: "held"; ids: string[] }
  | { kind: "unsaved" }
  | { kind: "pictures"; count: number };

type Props = {
  question: LeavePageQuestion | undefined;
  canCopy: boolean;
  isWorking: boolean;
  isFinalizingPictures: boolean;
  error: string | undefined;
  onStay: () => void;
  onKeep: () => void;
  onDelete: () => void;
  onLeave: () => void;
  onExitTransitionEnd: () => void;
};

/** Protects unsaved versions with a keyboard-accessible, explicit choice. */
export function LeavePageDialog({
  question,
  isWorking,
  isFinalizingPictures,
  onStay,
  onExitTransitionEnd,
  ...choices
}: Readonly<Props>): ReactNode {
  const count =
    question?.kind === "held"
      ? question.ids.length
      : question?.kind === "pictures"
        ? question.count
        : 0;
  const held = question?.kind === "held";
  return (
    <Modal
      opened={question !== undefined}
      onClose={() => {
        if (!isFinalizingPictures) {
          onStay();
        }
      }}
      onExitTransitionEnd={onExitTransitionEnd}
      title={<LeavePageDialogTitle question={question} />}
      size={440}
      withCloseButton={false}
      closeOnClickOutside={!isWorking}
      closeOnEscape={!isFinalizingPictures}
    >
      <LeavePageDialogContent
        held={held}
        pictures={question?.kind === "pictures"}
        count={count}
        isWorking={isWorking}
        isFinalizingPictures={isFinalizingPictures}
        onStay={onStay}
        {...choices}
      />
    </Modal>
  );
}
